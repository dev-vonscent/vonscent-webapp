import "server-only";
import { getShopExtras } from "@/features/extras/api";
import type { ShopExtraCard } from "@/features/extras/types";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import {
  DELIVERY_BLACKOUT_KEY,
  normalizeBlackout,
} from "@/lib/delivery-blackout";
import {
  FEATURED_LIMIT,
  POPUP_AUDIENCES,
  SHIPPING_ZONES,
  type PopupAudience,
} from "@/lib/constants";
import { getProductsByIds, getProductsByTag } from "@/features/products/api";
import type { HomeSectionRow } from "@/db/types";
import type { ProductListItem } from "@/lib/types";
import {
  DEFAULT_COLLECTION_SETTINGS,
  type CollectionCardData,
} from "@/features/collections/types";
import { reviewPointsOf } from "@/lib/loyalty";
import type { MenuPerks } from "@/components/shared/menu-perks";
import { getFeaturedCollections } from "@/features/collections/api";
import type { CardStatus } from "@/features/products/card-status";
import {
  collectionItem,
  productItem,
  type RailItem,
} from "@/features/products/rail";

/**
 * Content / settings data access (admin A8 + A10). Settings live in the
 * key/value `settings` table. Everything falls back
 * to sensible defaults so the storefront renders in demo mode.
 */

/**
 * Popup-ийн нэг слайд = нэг зураг (backlog G2). Гарчиг, текст, товч, купон
 * байхгүй — зар нь зураг дотроо. Хуучин хадгалагдсан слайдын `title` /
 * `ctaHref` талбарыг `normalizePopup` шинэ хэлбэрт хөрвүүлнэ.
 */
export interface PopupSlide {
  imageUrl: string | null;
  /** Зураг дээр дарахад очих холбоос; хоосон бол зөвхөн зураг. */
  href: string;
  /** ISO date strings; null = no bound. Slide shows only inside this window. */
  startsAt: string | null;
  endsAt: string | null;
  /** Хэнд харагдах — зочин, нэвтэрсэн эсвэл бүгд. */
  audience: PopupAudience;
}

/**
 * Popup нь зөвхөн нүүр хуудсанд, нүүр нээгдэх бүрд гарна (backlog G1) —
 * давтамж, session хязгаар байхгүй тул тохиргоо нь идэвх + слайдууд л.
 */
export interface PopupSettings {
  enabled: boolean;
  slides: PopupSlide[];
}
export interface SocialSettings {
  instagram: string;
  facebook: string;
  phone: string;
  email: string;
}
export interface TeamMember {
  name: string;
  role: string;
  image: string;
}
export interface AboutSettings {
  story: string;
  values: { title: string; desc: string }[];
  team: TeamMember[];
}
export interface ShippingZone {
  /** Stable id (A/B/C/R/X). Absent on rows saved before codes existed, which
   *  then fall back to matching on `name` — see zoneKey(). */
  code?: string;
  name: string;
  fee: number;
  /** false = zone we don't serve; checkout refuses the order. Legacy rows
   *  without the field are treated as deliverable. */
  deliverable?: boolean;
  /** true = countryside; remind the customer to name a transport pickup point. */
  remote?: boolean;
  /**
   * adm2 p-codes (optionally `code:khoroo`) this zone covers, so the server
   * can derive the zone from the address instead of trusting the dropdown
   * (todo.md B5b). Empty / absent = the zone is only ever picked by hand.
   */
  areas?: string[];
}
export interface ShippingSettings {
  zones: ShippingZone[];
}
export interface LoyaltySettings {
  earnPer: number;
  earnPoints: number;
  redeemRate: number;
}
/**
 * Бэлгийн үнэрүүдийн сан (backlog A2–A4): админ 6–8 ус сонгож, худалдан авагч
 * checkout дээр зөвхөн эндээс 1мл дээж сонгоно — купоны дараах барааны дүнгийн
 * 200,000₮ тутамд 1, эсвэл preset 5/10/20мл багц бүрийн баталгаа (ихийг нь).
 * Сан бол бүх бэлгийн ЦОРЫН ГАНЦ эх сурвалж; сар бүр солих үүрэггүй, админ
 * хүссэн үедээ шинэчилнэ.
 */
export interface GiftSettings {
  enabled: boolean;
  /** Бэлгийн санд буй уснуудын id (6–8 байлгахыг зөвлөнө). Хоосон бол
   * бэлгийн сонголт бүхэлдээ унтарна. */
  productIds: string[];
}
export interface StoreSettings {
  name: string;
  phone: string;
  email: string;
  address: string;
}

export const DEFAULT_POPUP: PopupSettings = {
  enabled: false,
  slides: [],
};
export const DEFAULT_SOCIAL: SocialSettings = {
  instagram: "https://www.instagram.com/von_scent/",
  facebook: "https://www.facebook.com/vonscent",
  phone: "",
  email: "vonscent.store@gmail.com",
};
export const DEFAULT_ABOUT: AboutSettings = {
  story: "",
  values: [],
  team: [],
};
export const DEFAULT_SHIPPING: ShippingSettings = {
  zones: SHIPPING_ZONES.map((z) => ({ ...z })),
};
export const DEFAULT_LOYALTY: LoyaltySettings = {
  earnPer: 100,
  earnPoints: 1,
  redeemRate: 1,
};
export const DEFAULT_GIFT: GiftSettings = {
  enabled: true,
  productIds: [],
};
export const DEFAULT_STORE: StoreSettings = {
  name: "vonscent",
  phone: "",
  email: "vonscent.store@gmail.com",
  address: "Улаанбаатар",
};

/** Fetch all settings rows once per request and index by key. */
const fetchSettings = cache(async (): Promise<Record<string, unknown>> => {
  const supabase = createPublicClient();
  if (!supabase) return {};
  const { data, error } = await supabase.from("settings").select("key, value");
  // Шидэнэ (#284): өгөгдмөл тохиргоо (холбоо барих, хүргэлтийн бүс, popup)
  // ISR-д болон checkout-ын тооцоонд «зөв» мэт орох ёсгүй.
  if (error) throw new Error(`settings failed: ${error.message}`);
  const out: Record<string, unknown> = {};
  for (const row of (data as { key: string; value: unknown }[] | null) ?? []) {
    out[row.key] = row.value;
  }
  return out;
});

async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const all = await fetchSettings();
  const v = all[key];
  if (v == null || typeof v !== "object") return fallback;
  return { ...fallback, ...(v as object) } as T;
}

/** G2-оос өмнөх слайдын хэлбэр — хадгалагдсан өгөгдөл л ийм байж болно. */
interface LegacyPopupSlide extends Partial<PopupSlide> {
  ctaHref?: string;
}

/**
 * Хадгалагдсан слайдыг одоогийн хэлбэрт оруулна: зурагтай слайд л үлдэнэ,
 * хуучин CTA холбоос нь href болно. Ингэснээр G2-оос өмнө оруулсан зурагтай
 * зар алдагдахгүй, зураггүй нь чимээгүй унана. Хуучин title/alt зэрэг
 * илүү талбарууд хаягдана.
 */
export function normalizePopup(raw: unknown): PopupSettings {
  const src = (raw ?? {}) as { enabled?: unknown; slides?: unknown };
  const slides = (
    Array.isArray(src.slides) ? src.slides : []
  ) as LegacyPopupSlide[];
  return {
    enabled: src.enabled === true,
    slides: slides
      .filter((s) => typeof s?.imageUrl === "string" && s.imageUrl.length > 0)
      .map((s) => ({
        imageUrl: s.imageUrl as string,
        href: (s.href ?? s.ctaHref ?? "").trim(),
        startsAt: s.startsAt ?? null,
        endsAt: s.endsAt ?? null,
        audience:
          s.audience && Object.hasOwn(POPUP_AUDIENCES, s.audience)
            ? s.audience
            : "all",
      })),
  };
}

export const getPopupSettings = async (): Promise<PopupSettings> =>
  normalizePopup((await fetchSettings()).popup);
export const getSocialSettings = async (): Promise<SocialSettings> => {
  // The 0013 seed left instagram/facebook as "", which would otherwise win
  // over the defaults in the merge — treat blank fields as unset.
  // Утас/имэйл нэг л эх сурвалжтай: Тохиргоо → Дэлгүүрийн мэдээлэл. Өмнө нь
  // «Сошиал холбоос» дээр ч давхар оруулдаг байсан тул хуучин утга нь зөвхөн
  // дэлгүүрийнх хоосон үед л нөөц болж үлдэнэ.
  const [stored, store] = await Promise.all([
    getSetting("social", DEFAULT_SOCIAL),
    getStoreSettings(),
  ]);
  return {
    instagram: stored.instagram || DEFAULT_SOCIAL.instagram,
    facebook: stored.facebook || DEFAULT_SOCIAL.facebook,
    phone: store.phone || stored.phone || DEFAULT_SOCIAL.phone,
    email: store.email || stored.email || DEFAULT_SOCIAL.email,
  };
};
export const getAboutSettings = () => getSetting("about", DEFAULT_ABOUT);
export const getShippingSettings = () =>
  getSetting("shipping", DEFAULT_SHIPPING);
export const getLoyaltySettings = () => getSetting("loyalty", DEFAULT_LOYALTY);
export const getStoreSettings = () => getSetting("store", DEFAULT_STORE);

/**
 * Гар утасны цэсний тайлбарт орох тоонууд — текстэд шууд бичвэл админ
 * тохиргоог өөрчлөхөд хуучирна. Админ → Тохиргоо хадгалахад
 * `revalidatePublic()` layout-ыг цэвэрлэдэг тул ISR-д хуучин тоо үлдэхгүй.
 * Нэг удаагийн `fetchSettings` (сошиал холбоостой хуваалцана).
 */
export const getMenuPerks = async (): Promise<MenuPerks> => {
  const all = await fetchSettings();
  const collection = {
    ...DEFAULT_COLLECTION_SETTINGS,
    ...((all.collection as object | null) ?? {}),
  };
  const pct = Number(collection.customDiscountPct);
  return {
    buildDiscountPct:
      collection.customEnabled && Number.isFinite(pct) && pct > 0 ? pct : 0,
    reviewPoints: reviewPointsOf(all.loyalty),
  };
};
export const getGiftSettings = () => getSetting("gift", DEFAULT_GIFT);
/** Админы хаасан хүргэлтийн өдрүүд ("yyyy-MM-dd", УБ). */
export const getDeliveryBlackoutDays = async (): Promise<string[]> =>
  normalizeBlackout((await fetchSettings())[DELIVERY_BLACKOUT_KEY]);

/** A curated home rail with its products already resolved (todo.md B7). */
export interface HomeSection {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  products: ProductListItem[];
  /** Зөвхөн 'featured' хэсэгт — «Онцлох» тэмдэгтэй багцууд, усуудтай холилдоно. */
  collections: CollectionCardData[];
  /** Хэсгийн төлөв — card бүр үүнийг харуулна («Онцлох» дотор «Онцлох»). */
  status: CardStatus | null;
  /** Зөвхөн 'extras' хэсэгт (0151) — нэмэлт барааны карт. */
  extras: ShopExtraCard[];
  /**
   * Ус, багц холимог дараалал (зөвхөн 'featured' хэсэгт) — байвал
   * `products` / `collections`-ийн оронд яг энэ дарааллаар харуулна.
   */
  items?: RailItem[];
}

/**
 * «Онцлох» — ус, багц нийлээд хамгийн сүүлд онцлох болгосон FEATURED_LIMIT
 * зүйл, шинэ нь эхэндээ (0144). 13 дахийг онцлох болгоход хамгийн эртнийх нь
 * DB-д автоматаар хасагддаг; одоо илүү байвал (0144-ийн өмнөх) энд тасална.
 */
async function getFeaturedRail(
  supabase: NonNullable<ReturnType<typeof createPublicClient>>,
): Promise<RailItem[]> {
  const [{ data: pRows, error: pErr }, { data: cRows, error: cErr }] =
    await Promise.all([
      supabase
        .from("products")
        .select("id, featured_at")
        .eq("is_featured", true),
      supabase
        .from("collections")
        .select("id, featured_at")
        .eq("is_featured", true)
        .eq("type", "base"),
    ]);
  // Шидэнэ (#284): өмнө нь энд 0144-өөс өмнөх сангийн нөөц дүрэм рүү
  // шилждэг байв — түр зуурын алдаа өөр эрэмбийг нүүрэнд нэг цаг үлдээнэ.
  const failed = pErr ?? cErr;
  if (failed) throw new Error(`featured rail failed: ${failed.message}`);

  type Row = { id: string; featured_at: string | null };
  const ranked = [
    ...((pRows as Row[] | null) ?? []).map((r) => ({ ...r, kind: "p" })),
    ...((cRows as Row[] | null) ?? []).map((r) => ({ ...r, kind: "c" })),
  ].sort(
    (a, b) =>
      (b.featured_at ?? "").localeCompare(a.featured_at ?? "") ||
      a.id.localeCompare(b.id),
  );

  // getProductsByIds нь нуусан/идэвхгүйг, getFeaturedCollections нь дууссан
  // багцыг хасдаг — харагдах ёстойг л үлдээнэ.
  const [products, collections] = await Promise.all([
    getProductsByIds(ranked.filter((r) => r.kind === "p").map((r) => r.id)),
    getFeaturedCollections(),
  ]);
  const productById = new Map(products.map((p) => [p.id, p]));
  const collectionById = new Map(collections.map((c) => [c.id, c]));
  return ranked.slice(0, FEATURED_LIMIT).flatMap((r): RailItem[] => {
    if (r.kind === "p") {
      const p = productById.get(r.id);
      return p ? [productItem(p)] : [];
    }
    const c = collectionById.get(r.id);
    return c ? [collectionItem(c)] : [];
  });
}

/**
 * Home page rails the admin composes (0023_home_sections).
 *
 * A 'manual' section keeps the admin's exact order; a 'tag' section is the
 * old marketing-tag rail expressed as a row, so «Онцлох» and «Шинээр ирсэн»
 * can be reordered against each other; a 'featured' section (0055) shows
 * whatever the admin ticked «Онцлох» on the product itself, so the two ways
 * of curating the home page never disagree. Empty sections are dropped rather
 * than rendering a heading with nothing under it.
 */
export async function getHomeSections(): Promise<HomeSection[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("home_sections")
    .select("*, home_section_products ( product_id, sort_order )")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  // Шидэнэ (#284): `[]` бол хэсэггүй нүүр ISR-д нэг цаг үлдэнэ.
  if (error) throw new Error(`home_sections failed: ${error.message}`);

  const rows =
    (data as unknown as
      | (HomeSectionRow & {
          home_section_products: { product_id: string; sort_order: number }[];
        })[]
      | null) ?? [];
  if (rows.length === 0) return [];

  const sections: HomeSection[] = [];
  for (const row of rows) {
    let products: ProductListItem[];
    let collections: CollectionCardData[] = [];
    let status: CardStatus | null = null;
    let extras: ShopExtraCard[] = [];
    let items: RailItem[] | undefined;
    if (row.kind === "extras") {
      // Туг хаалттай бол SQL хоосон буцаана — хэсэг алгасагдана.
      products = [];
      extras = (await getShopExtras())
        .filter((e) => !e.soldOut)
        .slice(0, row.max_items);
    } else if (row.kind === "tag" && row.tag) {
      products = await getProductsByTag(row.tag, row.max_items);
      if (row.tag !== "sale") status = row.tag;
    } else if (row.kind === "featured") {
      status = "featured";
      items = await getFeaturedRail(supabase);
      products = items.flatMap((it) =>
        it.kind === "product" ? [it.product] : [],
      );
      collections = items.flatMap((it) =>
        it.kind === "collection" ? [it.collection] : [],
      );
    } else {
      const ordered = [...row.home_section_products].sort(
        (a, b) => a.sort_order - b.sort_order,
      );
      // getProductsByIds filters out inactive/deleted products, so re-apply
      // the admin's order (and the cap) on what survived.
      const found = await getProductsByIds(ordered.map((p) => p.product_id));
      const byId = new Map(found.map((p) => [p.id, p]));
      products = ordered
        .map((p) => byId.get(p.product_id))
        .filter((p): p is ProductListItem => Boolean(p))
        .slice(0, row.max_items);
    }
    if (
      products.length === 0 &&
      collections.length === 0 &&
      extras.length === 0
    )
      continue;
    sections.push({
      id: row.id,
      title: row.title,
      subtitle: row.subtitle,
      href: row.href,
      products,
      collections,
      status,
      extras,
      items,
    });
  }
  return sections;
}
