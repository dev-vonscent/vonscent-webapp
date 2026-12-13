import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  CACHE_TAG_CATALOG,
  CACHE_TAG_FEATURE_FLAGS,
  CACHE_TAG_STOCK,
} from "@/lib/cache-tags";
import { isSupabaseConfigured } from "@/lib/env";
import {
  HOT_COLLECTIONS_COUNT,
  NEW_COLLECTIONS_COUNT,
  type BottleStyle,
} from "@/lib/constants";
import { publicUrl } from "@/lib/storage/storage";
import { BOTTLE_MASTER_PATH } from "@/features/admin/bottle-image";
import { createPublicClient } from "@/lib/supabase/public";
import { callRpc } from "@/lib/supabase/rpc";
import type { CatalogFilters } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import {
  expandGenders,
  getCatalog,
  getProductDetailsByIds,
} from "@/features/products/api";
import {
  catalogPrice,
  filterCatalogCollections,
  sortCatalogCollections,
} from "./catalog-filter";
import {
  discountRange,
  markDisabledMls,
  priceWithBundleEvent,
} from "./pricing";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getLiveSaleEvents } from "@/features/sale-events/api";
import { topUpRandom } from "@/features/products/rail";
import { dailyRandom } from "@/lib/seeded-random";
import { DEFAULT_COLLECTION_SETTINGS } from "./types";
import type {
  BuilderProduct,
  Collection,
  CollectionEvent,
  CollectionMember,
  CollectionSettings,
} from "./types";
import type { ProductDetail } from "@/lib/types";
import type { Gender, TagKind } from "@/db/types";

/**
 * Collection data access. Reads `collections` + `collection_items` from
 * Supabase and resolves each member to its live product (price + stock) via the
 * cached product fetch, then prices the bundle per ml. Collections are DB-only,
 * so demo mode (no Supabase) returns empty lists.
 */

interface DbCollection {
  id: string;
  slug: string;
  type: "base" | "custom";
  user_id: string | null;
  name: string;
  gender: Gender;
  description: string | null;
  usage_description?: string | null;
  rating_avg?: number | string | null;
  rating_count?: number | null;
  discount_pct: number | string;
  image_url: string | null;
  bottle_style?: BottleStyle | null;
  is_active: boolean;
  is_featured: boolean;
  created_at: string;
  collection_items: { product_id: string; sort_order: number }[];
  collection_ml_discounts?: {
    ml: number;
    discount_pct: number | string | null;
    price: number | null;
  }[];
  /** Гараар хаасан хэмжээнүүд (0220). Хуучин сан / seed-д байхгүй байж болно. */
  disabled_mls?: number[] | null;
  collection_tags?: { tags: { kind: TagKind } | null }[];
}

const SELECT = `
  id, slug, type, user_id, name, gender, description, usage_description,
  rating_avg, rating_count, discount_pct, image_url, bottle_style, is_active,
  is_featured, created_at, disabled_mls,
  collection_items ( product_id, sort_order ),
  collection_ml_discounts ( ml, discount_pct, price ),
  collection_tags ( tags ( kind ) )
`;

/** Per-size overrides as a plain ml → % map (0051). */
function toMlDiscounts(row: DbCollection): Record<number, number> {
  const out: Record<number, number> = {};
  for (const d of row.collection_ml_discounts ?? []) {
    if (d.discount_pct != null) out[d.ml] = Number(d.discount_pct);
  }
  return out;
}

export const getCollectionSettings = cache(
  async (): Promise<CollectionSettings> => {
    if (!isSupabaseConfigured) return DEFAULT_COLLECTION_SETTINGS;
    const supabase = createPublicClient();
    if (!supabase) return DEFAULT_COLLECTION_SETTINGS;
    const { data, error } = await supabase
      .from("settings")
      .select("value")
      .eq("key", "collection")
      .maybeSingle();
    // Шидэнэ: өгөгдмөл хөнгөлөлтөөр үнэлсэн багц ISR-д кэшлэгдэх ёсгүй.
    if (error) throw new Error(`collection settings failed: ${error.message}`);
    return {
      ...DEFAULT_COLLECTION_SETTINGS,
      ...((data?.value as Partial<CollectionSettings>) ?? {}),
    };
  },
);

function toMember(p: ProductDetail): CollectionMember {
  const variantByMl: CollectionMember["variantByMl"] = {};
  for (const v of p.variants) {
    if (v.isActive) {
      variantByMl[v.ml] = {
        variantId: v.id,
        price: v.price,
        basePrice: v.basePrice,
        // Савны түгжээ (0095) орсон эсэх нь багцад ЧУХАЛ: эрэгтэй гишүүнтэй
        // багцын 10ml нь эрэгтэй 10ml сав дуусахад бүхэлдээ боломжгүй болно.
        inStock: v.sellable,
      };
    }
  }
  return {
    productId: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    image: p.image,
    scentFamilies: p.scentFamilies,
    seasons: p.seasons,
    variantByMl,
  };
}

function build(
  row: DbCollection,
  productById: Map<string, ProductDetail>,
  settings: CollectionSettings,
  event: CollectionEvent | null = null,
): Collection {
  const items = [...row.collection_items].sort(
    (a, b) => a.sort_order - b.sort_order,
  );
  const members = items
    .map((it) => productById.get(it.product_id))
    .filter((p): p is ProductDetail => Boolean(p))
    .map(toMember);

  // A member the admin hid / deleted drops out of the active product set, so a
  // short roster means the bundle can't be sold (§9).
  const complete = members.length === items.length && members.length > 0;
  const discountPct = Number(row.discount_pct);
  const mlDiscounts = toMlDiscounts(row);
  // 16.7: LIVE арга хэмжээний хувь суурь хувийг ОРЛОНО (greatest) — туг
  // хаалттай / event-гүй бол `event` null → өмнөх шигээ.
  const priced = priceWithBundleEvent(
    members,
    discountPct,
    mlDiscounts,
    settings.roundTo,
    event,
  );
  // Админы хаасан хэмжээ (0220): үнэ нь харагдахгүй, худалдан авах боломжгүй.
  const prices = markDisabledMls(priced.prices, row.disabled_mls);
  // Event-ийн тэмдэг зөвхөн зарагдах хэмжээний хэмнэлтээр.
  const liveEvent =
    priced.event && prices.some((p) => p.eventSaving) ? priced.event : null;
  const availableMls = complete
    ? prices.filter((p) => p.available).map((p) => p.ml)
    : [];
  const sellable = prices.filter((p) => availableMls.includes(p.ml));
  const startingPrice = sellable.length
    ? Math.min(...sellable.map((p) => p.price))
    : 0;

  return {
    id: row.id,
    slug: row.slug,
    type: row.type,
    name: row.name,
    gender: row.gender,
    description: row.description ?? "",
    usageDescription: row.usage_description ?? "",
    ratingAvg: Number(row.rating_avg ?? 0),
    ratingCount: row.rating_count ?? 0,
    discountPct,
    mlDiscounts,
    discountRange: discountRange(
      prices.filter((p) => !p.disabled),
      availableMls,
    ),
    tags: (row.collection_tags ?? [])
      .map((t) => t.tags?.kind)
      .filter((k): k is TagKind => Boolean(k)),
    image: row.image_url ?? members[0]?.image?.url ?? null,
    bottleImage: row.bottle_style
      ? publicUrl(BOTTLE_MASTER_PATH(row.bottle_style))
      : null,
    isActive: row.is_active,
    isFeatured: row.is_featured,
    members,
    prices,
    availableMls,
    startingPrice,
    soldOut: availableMls.length === 0,
    createdAt: row.created_at,
    // Хэмнэлт өгч буй хэмжээ байвал л — суурь хувь нь илүү бол event-гүй.
    event: liveEvent,
  };
}

// ── Арга хэмжээнд орсон багц (task 16.7, 0190) ───────────────────────────

interface LiveBundleRow {
  collection_id: string;
  ml: number;
  pct: number;
  event_slug: string;
  event_name: string;
}

function toBundleEvents(
  rows: readonly LiveBundleRow[],
): Record<string, CollectionEvent> {
  const out: Record<string, CollectionEvent> = {};
  for (const r of rows) {
    const e = (out[r.collection_id] ??= {
      slug: r.event_slug,
      name: r.event_name,
      pcts: {},
    });
    e.pcts[r.ml] = Number(r.pct);
  }
  return out;
}

async function readLiveBundleRows(): Promise<LiveBundleRow[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];
  const { data, error } = await callRpc<LiveBundleRow[]>(
    supabase,
    "live_event_collection_discounts",
    {},
  );
  // Шиднэ (#284): хоосон хариу кэшлэгдвэл event-ийн үнэ нэг цаг алга болно.
  if (error)
    throw new Error(`live_event_collection_discounts: ${error.message}`);
  return data ?? [];
}

/**
 * Каталог / багцын хуудсанд: кэштэй (1 цаг, `catalog` — админы бичилт ба
 * шөнийн `midnight-revalidate` цэвэрлэнэ). Event-ийн хил УБ 00:00.
 */
const fetchLiveBundleRows = unstable_cache(
  readLiveBundleRows,
  ["live-event-collection-discounts"],
  { revalidate: 3600, tags: [CACHE_TAG_CATALOG, CACHE_TAG_FEATURE_FLAGS] },
);

async function bundleEventsEnabled(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const [events, bundles] = await Promise.all([
    isFeatureEnabled("sale_events"),
    isFeatureEnabled("sale_event_bundles"),
  ]);
  return events && bundles;
}

/**
 * collectionId → LIVE арга хэмжээ (нэр, slug, хэмжээ бүрийн хувь). Туг
 * хаалттай / demo → хоосон. Кэш хоцрогдлыг `getLiveSaleEvents()` (одоогийн
 * цагаар шүүдэг)-ээр давхар шүүнэ — дууссан event-ийн хувь үлдэхгүй.
 */
export async function getLiveBundleEvents(): Promise<
  Record<string, CollectionEvent>
> {
  if (!(await bundleEventsEnabled())) return {};
  const [rows, live, showEnds] = await Promise.all([
    fetchLiveBundleRows(),
    getLiveSaleEvents(),
    isFeatureEnabled("sale_display"),
  ]);
  const endsBySlug = new Map(live.map((e) => [e.slug, e.endsAt]));
  const events = toBundleEvents(
    rows.filter((r) => endsBySlug.has(r.event_slug)),
  );
  // Картын тоолуур (task 2.2): дуусах мөч нь `live_sale_events`-ээс (ижил
  // кэш, `catalog` tag). Туг хаалттай бол HTML-д огт орохгүй.
  if (showEnds) {
    for (const e of Object.values(events)) e.endsAt = endsBySlug.get(e.slug);
  }
  return events;
}

/** Захиалгын мөчийн (кэшгүй) нэг багцын event — `priceCollectionLines`. */
async function getLiveBundleEventFresh(
  collectionId: string,
): Promise<CollectionEvent | null> {
  if (!(await bundleEventsEnabled())) return null;
  const rows = (await readLiveBundleRows()).filter(
    (r) => r.collection_id === collectionId,
  );
  return toBundleEvents(rows)[collectionId] ?? null;
}

/** All active base collections, resolved with live member data. */

/**
 * Багцын гишүүдийг ЗӨВХӨН тэдгээрийн id-гаар уншина.
 *
 * Өмнө нь энэ гурван дуудагч бүгд `fetchProducts()`-оор БҮХ идэвхтэй барааг
 * (зураг, хэмжээ, үлдэгдэл, таг) татаж аваад дундаас нь 3–5 гишүүнээ олдог
 * байв — хэрэглэгчийн «Миний багцууд» хуудсыг дангаараа хамгийн удаан хуудас
 * болгож байсан шалтгаан. Одоо зөвхөн хэрэгтэй мөрүүд ирнэ.
 */
async function membersById(
  rows: DbCollection[],
): Promise<Map<string, ProductDetail>> {
  const ids = [
    ...new Set(
      rows.flatMap((r) => (r.collection_items ?? []).map((i) => i.product_id)),
    ),
  ];
  const products = await getProductDetailsByIds(ids);
  return new Map(products.map((p) => [p.id, p]));
}

export const getBaseCollections = cache(async (): Promise<Collection[]> => {
  if (!isSupabaseConfigured) return [];
  // Шидэнэ (#284): `[]` буцаавал «багц алга» хуудас ISR-д нэг цаг үлдэнэ.
  return fetchBaseCollections();
});

/**
 * Хуудас бүр (каталог, нүүр) энийг уншдаг бөгөөд 3–4 дараалсан round-trip
 * (багц → гишүүд → савны түгжээ → таг) — React `cache()` ганцаараа нэг
 * хүсэлтийн дотор л хадгалдаг тул каталог нээх бүрт ~0.6с зарцуулдаг байв.
 * `catalogSearch`-тэй ижил цонх, tag: гишүүн усны үлдэгдэл тул `stock` —
 * захиалга бүр (`revalidateStock()`), админы засвар `catalog`-оор
 * (`revalidatePublic()`). Алдаа ШИДНЭ — хоосон жагсаалт cache-д үлдэж
 * «багц алга» болохгүйн тулд.
 */
const fetchBaseCollections = unstable_cache(
  async (): Promise<Collection[]> => {
    const supabase = createPublicClient();
    if (!supabase) throw new Error("base collections: no supabase client");

    const [{ data, error }, settings, newIds, hotIds, events] =
      await Promise.all([
        supabase
          .from("collections")
          .select(SELECT)
          .eq("type", "base")
          .eq("is_active", true)
          .order("is_featured", { ascending: false })
          .order("name"),
        getCollectionSettings(),
        newestCollectionIds(),
        bestSellerCollectionIds(),
        getLiveBundleEvents(),
      ]);
    if (error || !data) {
      throw new Error(`base collections: ${error?.message ?? "no rows"}`);
    }

    const rows = data as unknown as DbCollection[];
    const productById = await membersById(rows);
    const newSet = new Set(newIds.slice(0, NEW_COLLECTIONS_COUNT));
    const hotSet = new Set(hotIds.slice(0, HOT_COLLECTIONS_COUNT));
    return rows.map((row) => {
      const c = build(row, productById, settings, events[row.id] ?? null);
      // «Шинэ»/«Эрэлттэй» нь устай адил автомат — админы хуучин сонголтыг
      // (collection_tags) үл тооно; «Хямдрал»-ыг хөнгөлөлтийн badge хэлнэ.
      const tags: TagKind[] = [];
      if (hotSet.has(c.id)) tags.push("hot");
      if (newSet.has(c.id)) tags.push("new");
      return { ...c, tags };
    });
  },
  ["base-collections"],
  {
    revalidate: 3600,
    tags: [CACHE_TAG_CATALOG, CACHE_TAG_FEATURE_FLAGS, CACHE_TAG_STOCK],
  },
);

/** Идэвхтэй багцын id-ууд, шинэ нь эхэндээ. */
const newestCollectionIds = cache(async (): Promise<string[]> => {
  const supabase = createPublicClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("collections")
    .select("id")
    .eq("type", "base")
    .eq("is_active", true)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`newest collections failed: ${error.message}`);
  return ((data as { id: string }[] | null) ?? []).map((r) => r.id);
});

/** Төлөгдсөн борлуулалтаар эрэмбэлсэн багцын id-ууд (0122). */
const bestSellerCollectionIds = cache(async (): Promise<string[]> => {
  const supabase = createPublicClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("top_seller_collections", {
    p_limit: 50,
  });
  if (error) throw new Error(`top_seller_collections failed: ${error.message}`);
  return ((data as { collection_id: string }[] | null) ?? []).map(
    (r) => r.collection_id,
  );
});

/** Featured base collections for the home rail (all of them without `limit`). */
export async function getFeaturedCollections(
  limit?: number,
): Promise<Collection[]> {
  const all = await getBaseCollections();
  return all.filter((c) => c.isFeatured && !c.soldOut).slice(0, limit);
}

/** `ids`-ийн дарааллаар, зарагдаж байгаа багцуудаас эхний `limit`. */
async function pickInOrder(ids: string[], limit: number) {
  const byId = new Map((await getBaseCollections()).map((c) => [c.id, c]));
  return ids
    .map((id) => byId.get(id))
    .filter((c): c is Collection => c !== undefined && !c.soldOut)
    .slice(0, limit);
}

/** Хамгийн сүүлд нэмэгдсэн багцууд (нүүрний «Шинээр ирсэн»). */
export async function getNewestCollections(
  limit: number,
): Promise<Collection[]> {
  if (!isSupabaseConfigured) return [];
  return pickInOrder(await newestCollectionIds(), limit);
}

/**
 * Нүүрний «Эрэлттэй» rail-ийн багцууд: хамгийн их зарагдсан нь эхэлж,
 * `count`-д хүрэхгүй бол зарагдаж байгаа бусад багцаас санамсаргүй нөхнө.
 * Нөхөлт өдрийн seed-тэй (`dailyRandom`) — ISR-ийн дахин үүсгэлт бүрт өөр
 * багц гарахгүй; pool-ийг id-аар эрэмбэлж, ижил нэртэй багцын DB дараалал
 * ч нөлөөлөхгүй.
 */
export async function getHotRailCollections(
  count: number,
): Promise<Collection[]> {
  if (!isSupabaseConfigured) return [];
  const ranked = await pickInOrder(await bestSellerCollectionIds(), count);
  const pool = (await getBaseCollections())
    .filter((c) => !c.soldOut)
    .sort((a, b) => a.id.localeCompare(b.id));
  return topUpRandom(ranked, pool, count, dailyRandom("home-hot-collections"));
}

/**
 * Каталогт гарах багцууд — устай ижил шүүлтүүр, эрэмбээр
 * (`filterCatalogCollections`), дууссан нь ч. Зөвхөн эхний хуудсанд, таарсан
 * бүгдээрээ — гарчгийн «N багц» харагдаж буйтайгаа таарна.
 */
export async function getCatalogCollections(
  filters: CatalogFilters,
): Promise<{ items: Collection[]; total: number }> {
  if (filters.kind === "perfume") return { items: [], total: 0 };
  // Арга хэмжээ (`?event=`): зөвхөн тэр LIVE арга хэмжээнд орсон бэлэн багц
  // (16.7). Туг `sale_event_bundles` хаалттай бол `event` хэзээ ч бөглөгдөхгүй
  // → өмнөх шигээ хоосон (`filterCatalogCollections`).
  const matched = sortCatalogCollections(
    filterCatalogCollections(await getBaseCollections(), {
      ...filters,
      gender: expandGenders(filters.gender),
    }),
    filters.sort,
  );
  return {
    items: (filters.page ?? 1) > 1 ? [] : matched,
    total: matched.length,
  };
}

/**
 * Каталогт гардаг багцын (дууссан нь ч) үнийн муж — үнийн slider-ийг
 * (`getPriceBounds`, зөвхөн ус) өргөтгөхөд. Багцгүй бол null.
 */
export async function getCollectionPriceBounds(): Promise<{
  min: number;
  max: number;
} | null> {
  const prices = (await getBaseCollections())
    .map(catalogPrice)
    .filter((p) => p > 0);
  if (!prices.length) return null;
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/** One active base collection by slug (null when missing / not sellable roster). */
/**
 * Request-scoped (`cache`): багцын layout (404 шалгалт), `generateMetadata`,
 * хуудас гурвуулаа нэг хүсэлтэд дуудна — сан руу нэг л удаа.
 */
export const getCollectionBySlug = cache(async function getCollectionBySlug(
  slug: string,
): Promise<Collection | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = createPublicClient();
  if (!supabase) return null;

  const [{ data, error }, settings, events] = await Promise.all([
    supabase
      .from("collections")
      .select(SELECT)
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle(),
    getCollectionSettings(),
    getLiveBundleEvents(),
  ]);
  // Алдаа ≠ «байхгүй»: null нь notFound() болж 404 кэшлэгдэнэ.
  if (error) throw new Error(`collection by slug failed: ${error.message}`);
  if (!data) return null;

  const row = data as unknown as DbCollection;
  return build(row, await membersById([row]), settings, events[row.id] ?? null);
});

/** The signed-in user's saved custom collections (owner-scoped via RLS). */
export async function getMyCollections(): Promise<Collection[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const [{ data, error }, settings] = await Promise.all([
    supabase
      .from("collections")
      .select(SELECT)
      .eq("type", "custom")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    getCollectionSettings(),
  ]);
  if (error || !data) return [];

  const rows = data as unknown as DbCollection[];
  const productById = await membersById(rows);
  return rows.map((row) => build(row, productById, settings));
}

/** Pricing facts for a base collection — used to re-price a bundle at checkout. */
export async function getCollectionOrderInfo(id: string): Promise<{
  name: string;
  /** Default %, for a size with no override. */
  discountPct: number;
  /** Per-size overrides (0051) — the ordered ml is priced from these. */
  mlDiscounts: Record<number, number>;
  /** Product ids of the collection's roster — the order must match it. */
  memberProductIds: string[];
  /** Админы хаасан хэмжээнүүд (0220) — эдгээрээр захиалга авахгүй. */
  disabledMls: number[];
  /** LIVE арга хэмжээ (16.7) — захиалгын мөчөөр, кэшгүй. Туг хаалттай → null. */
  event: CollectionEvent | null;
} | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = createPublicClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("collections")
    .select(
      "name, discount_pct, disabled_mls, collection_items ( product_id ), collection_ml_discounts ( ml, discount_pct )",
    )
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  if (!data) return null;
  const row = data as {
    name: string;
    discount_pct: number;
    disabled_mls: number[] | null;
    collection_items: { product_id: string }[] | null;
    collection_ml_discounts:
      | {
          ml: number;
          discount_pct: number | string | null;
        }[]
      | null;
  };
  const mlDiscounts: Record<number, number> = {};
  for (const d of row.collection_ml_discounts ?? []) {
    if (d.discount_pct != null) mlDiscounts[d.ml] = Number(d.discount_pct);
  }
  return {
    name: row.name,
    discountPct: Number(row.discount_pct),
    mlDiscounts,
    memberProductIds: (row.collection_items ?? []).map((i) => i.product_id),
    disabledMls: row.disabled_mls ?? [],
    event: await getLiveBundleEventFresh(id),
  };
}

/**
 * Багц үүсгэх хуудсын НЭГ ХУУДАС бараа.
 *
 * Шүүлт / эрэмбэ / хуудаслалт нь `catalog_search()` дотор — каталогийн
 * хуудастай ЯГ нэг эх сурвалж, тиймээс хоёр дэлгэц хэзээ ч өөр бараа
 * харуулахгүй. Дараа нь зөвхөн тэр хуудсанд харагдах барааны хэмжээнүүдийг
 * `product_variants_for()`-оор нэмж уншина (0064).
 *
 * Өмнө нь энэ функц БҮХ идэвхтэй барааг хэмжээ бүрийнх нь хамт буцааж, шүүлт,
 * эрэмбэ, хуудаслалт нь браузарт хийгддэг байв — 75 бараатай үед хуудас 405 KB.
 */
export async function getBuilderProducts(
  filters: CatalogFilters = {},
): Promise<{
  items: BuilderProduct[];
  total: number;
  page: number;
  perPage: number;
}> {
  const { items, total, page, perPage } = await getCatalog({
    ...filters,
    // Багц дотор багц орохгүй — builder «Төрөл»-гүй тул хуучин `?kind=bundle`
    // холбоос жагсаалтыг арилгах аргагүй хоосон болгох ёсгүй.
    kind: undefined,
    perPage: filters.perPage ?? BUILDER_PER_PAGE,
  });
  if (!items.length) return { items: [], total, page, perPage };

  const supabase = createPublicClient();
  const extra = new Map<
    string,
    { availableMl: number; variantByMl: BuilderProduct["variantByMl"] }
  >();
  if (!supabase) {
    // Demo горим (эсвэл RPC байхгүй сан): seed каталогаас нөхнө. Үгүй бол
    // бүх ус «энэ хэмжээнд байхгүй» гэж харагдана.
    for (const p of await getProductDetailsByIds(items.map((i) => i.id))) {
      extra.set(p.id, {
        availableMl: p.availableMl,
        variantByMl: Object.fromEntries(
          p.variants
            .filter((v) => v.isActive)
            .map((v) => [
              v.ml,
              // `inStock` нь «энэ хэмжээг одоо авч болох уу» — үлдэгдэл ба
              // савны түгжээ (0095) хоёуланг агуулна (RPC-тэй ижил).
              {
                variantId: v.id,
                price: v.price,
                basePrice: v.basePrice,
                inStock: v.sellable,
              },
            ]),
        ),
      });
    }
  }
  if (supabase) {
    const { data } = await callRpc<
      {
        product_id: string;
        available_ml: number;
        variants: Record<string, BuilderProduct["variantByMl"][number]> | null;
      }[]
    >(supabase, "product_variants_for", { p_ids: items.map((i) => i.id) });
    if (!data?.length) {
      // 0064 хэрэгжээгүй сан дээр ч үүсгэгч ажиллана.
      for (const p of await getProductDetailsByIds(items.map((i) => i.id))) {
        extra.set(p.id, {
          availableMl: p.availableMl,
          variantByMl: Object.fromEntries(
            p.variants
              .filter((v) => v.isActive)
              .map((v) => [
                v.ml,
                {
                  variantId: v.id,
                  price: v.price,
                  basePrice: v.basePrice,
                  inStock: v.sellable,
                },
              ]),
          ),
        });
      }
    }
    for (const row of data ?? []) {
      extra.set(row.product_id, {
        availableMl: row.available_ml,
        variantByMl: Object.fromEntries(
          Object.entries(row.variants ?? {}).map(
            ([ml, v]) => [Number(ml), v] as const,
          ),
        ) as BuilderProduct["variantByMl"],
      });
    }
  }

  return {
    items: items.map((p) => ({
      productId: p.id,
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      gender: p.gender,
      image: p.image,
      soldOut: p.soldOut,
      availableMl: extra.get(p.id)?.availableMl ?? 0,
      variantByMl: extra.get(p.id)?.variantByMl ?? {},
      scentFamilies: p.scentFamilies,
      seasons: p.seasons,
      tags: p.tags,
      startingPrice: p.startingPrice,
      createdAt: p.createdAt,
      ratingCount: p.ratingCount,
    })),
    total,
    page,
    perPage,
  };
}

/** Багц үүсгэгчийн нэг хуудсанд хэдэн бараа. Каталогийнхаас өгөөмөр: энд
 *  сонголт хийж байгаа тул нэг дэлгэцэнд илүү олон ус харагдах нь дээр. */
export const BUILDER_PER_PAGE = 24;
