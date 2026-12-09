import type { CatalogFilters, ProductListItem } from "@/lib/types";
import type {
  Collection,
  CollectionCardData,
} from "@/features/collections/types";
import { catalogPrice } from "@/features/collections/catalog-filter";
import { CATALOG_BUNDLE_EVERY } from "@/lib/constants";

/**
 * Нүүрний rail-ийн нэг нүд — ус эсвэл багц. «Эрэлттэй», «Онцлох», «Шинээр
 * ирсэн» гурав хоёуланг нь хольж харуулна (клиент, 2026-10).
 */
export type RailItem =
  | { kind: "product"; product: ProductListItem }
  | { kind: "collection"; collection: CollectionCardData };

export const productItem = (product: ProductListItem): RailItem => ({
  kind: "product",
  product,
});
export const collectionItem = (collection: CollectionCardData): RailItem => ({
  kind: "collection",
  collection: toCardData(collection),
});

/** Тайлбарыг хасна — `CollectionCardData`-г үз. */
export function toCardData(c: CollectionCardData): CollectionCardData {
  const rest: Partial<Collection> = { ...(c as Collection) };
  delete rest.description;
  delete rest.usageDescription;
  return rest as CollectionCardData;
}

/**
 * Fisher–Yates, оролтыг өөрчлөхгүй. Сервер дээр (ISR) `random`-д
 * `dailyRandom()` (`@/lib/seeded-random`) дамжуул — `Math.random` бол
 * дахин үүсгэлт бүрт HTML өөрчлөгдөж кэш дахин бичигдэнэ.
 */
export function shuffle<T>(xs: readonly T[], random = Math.random): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * `size` нүдтэй rail: багц `maxCollections` хүртэл, үлдсэнийг ус нөхнө —
 * 3 багц л байвал 9 ус + 3 багц. Ус дутвал rail богино гарна.
 */
export function fillRail(
  products: readonly ProductListItem[],
  collections: readonly CollectionCardData[],
  size: number,
  maxCollections: number,
): { products: ProductListItem[]; collections: CollectionCardData[] } {
  const picked = collections.slice(0, Math.min(maxCollections, size));
  return {
    products: products.slice(0, size - picked.length),
    collections: picked,
  };
}

/**
 * Эрэмбэ хадгалан `every` ус тутамд нэг багц: ус₁…ус₄, багц₁, ус₅… Ус
 * дуусвал үлдсэн багц араас нь — гэхдээ дараагийн хуудас үлдсэн бол
 * (`complete` false) хүлээнэ, эс бөгөөс багцууд хуудас бүрийн сүүлд бөөгнөрнө.
 */
export function sprinkle(
  products: readonly ProductListItem[],
  collections: readonly CollectionCardData[],
  every: number,
  complete: boolean,
): RailItem[] {
  const out: RailItem[] = [];
  let j = 0;
  products.forEach((p, i) => {
    out.push(productItem(p));
    if ((i + 1) % every === 0 && j < collections.length)
      out.push(collectionItem(collections[j++]));
  });
  if (complete || products.length === 0)
    for (; j < collections.length; j++)
      out.push(collectionItem(collections[j]));
  return out;
}

/**
 * Эхлээд `ranked`-ээс (эрэмбээрээ) `count` хүртэл, дутуугаа `pool`-ийн
 * үлдсэнээс санамсаргүй нөхнө — «Эрэлттэй» rail-д 3 багц заавал байх ёстой,
 * нэг л багц зарагдсан байсан ч (клиент, 2026-10).
 */
export function topUpRandom<T extends { id: string }>(
  ranked: readonly T[],
  pool: readonly T[],
  count: number,
  random = Math.random,
): T[] {
  const picked = ranked.slice(0, count);
  const taken = new Set(picked.map((x) => x.id));
  const rest = shuffle(
    pool.filter((x) => !taken.has(x.id)),
    random,
  );
  return [...picked, ...rest.slice(0, Math.max(count - picked.length, 0))];
}

/** «Эрэлттэй» rail-ийн эхний багц орох хамгийн хойд байр (0-ээс) — 4 дэх нүд. */
const LEAD_COLLECTION_MAX = 3;

/**
 * Ус эрэмбээрээ (эрэлтээр) үлдэж, багц устай эрэлтээр өрсөлдөхгүй (клиент,
 * 2026-10):
 *  - эхний нүд үргэлж хамгийн эрэлттэй ус;
 *  - нэг багц заавал 2, 3, 4 дэх нүдний аль нэгэнд (санамсаргүй);
 *  - үлдсэн багцууд түүнээс хойш санамсаргүй байранд.
 */
export function scatterCollections(
  products: readonly ProductListItem[],
  collections: readonly CollectionCardData[],
  random = Math.random,
): RailItem[] {
  if (!products.length || !collections.length) {
    return [...products.map(productItem), ...collections.map(collectionItem)];
  }
  const n = products.length + collections.length;
  // Үлдсэн багцуудад хойно нь байр үлдэх ёстой — ус цөөн үед хязгаарлана.
  const leadMax = Math.min(LEAD_COLLECTION_MAX, n - collections.length);
  const lead = 1 + Math.floor(random() * leadMax);
  const after = Array.from({ length: n - lead - 1 }, (_, i) => lead + 1 + i);
  const slots = new Set([
    lead,
    ...shuffle(after, random).slice(0, collections.length - 1),
  ]);
  const out: RailItem[] = [];
  let p = 0;
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (slots.has(i)) out.push(collectionItem(collections[c++]));
    else out.push(productItem(products[p++]));
  }
  return out;
}

/** Ус, багцыг санамсаргүй дарааллаар холино. */
export function mixRandom(
  products: readonly ProductListItem[],
  collections: readonly CollectionCardData[],
  random = Math.random,
): RailItem[] {
  return shuffle(
    [...products.map(productItem), ...collections.map(collectionItem)],
    random,
  );
}

type CatalogSort = CatalogFilters["sort"];

/** Эрэмбэ нь утгаар тодорхойлогддог эрэмбүүд — багц байрандаа шигдэнэ. */
function sortKey(sort: CatalogSort) {
  switch (sort) {
    case "price_asc":
      return (a: RailItem, b: RailItem) => price(a) - price(b);
    case "price_desc":
      return (a: RailItem, b: RailItem) => price(b) - price(a);
    case "name":
      return (a: RailItem, b: RailItem) => name(a).localeCompare(name(b));
    case "discount":
      return (a: RailItem, b: RailItem) => discount(b) - discount(a);
    default:
      return null;
  }
}
const price = (it: RailItem) =>
  it.kind === "product"
    ? it.product.startingPrice
    : catalogPrice(it.collection);
/** Ус: хамгийн их хувь (`sale.maxPct`); багц: багцын хувь (2.7). */
const discount = (it: RailItem) =>
  it.kind === "product"
    ? (it.product.sale?.maxPct ?? 0)
    : it.collection.discountRange.max;
const name = (it: RailItem) =>
  it.kind === "product" ? it.product.name : it.collection.name;

/**
 * Каталогийн холимог жагсаалт. Үнэ/нэр/хямдралаар эрэмбэлсэн бол багц бүр
 * эрэмбэн дэх байрандаа орно; ачаалагдаагүй хуудас үлдсэн үед (`complete`
 * false) сүүлийн усны цаана орох багцууд дараагийн хуудсыг хүлээнэ —
 * эс бөгөөс 24 дэх усны дараа үнэтэй багц гараад, дараагийн хуудсанд
 * хямд ус ирж эрэмбэ эвдэрнэ. Бусад эрэмбэд (санал болгох, шинэ…)
 * `CATALOG_BUNDLE_EVERY` ус тутамд нэг багц (`sprinkle`).
 */
export function mixCatalog(
  products: readonly ProductListItem[],
  collections: readonly CollectionCardData[],
  sort: CatalogSort,
  complete: boolean,
): RailItem[] {
  const cmp = sortKey(sort);
  if (!cmp)
    return sprinkle(products, collections, CATALOG_BUNDLE_EVERY, complete);

  const ps = products.map(productItem);
  const last = ps[ps.length - 1];
  const cs = collections
    .map(collectionItem)
    .filter((c) => complete || !last || cmp(c, last) <= 0);
  const out: RailItem[] = [];
  let i = 0;
  let j = 0;
  while (i < ps.length || j < cs.length) {
    // Тэнцвэл ус түрүүлнэ — тогтвортой.
    if (j >= cs.length || (i < ps.length && cmp(ps[i], cs[j]) <= 0))
      out.push(ps[i++]);
    else out.push(cs[j++]);
  }
  return out;
}

/**
 * «Хямдралтай» rail-ийн эрэмбэ (task 2.1):
 *  1. хямдрал дуусах мөч ойр нь эхэнд — хугацаагүй нь бүгдийн ард;
 *  2. ижил бол хувь (`maxPct`) их нь эхэнд;
 *  3. бүгд ижил бол санамсаргүй — сервер дээр `dailyRandom()` дамжуул (ISR).
 * Өнгөрсөн дуусах мөч (хоцорсон өгөгдөл) хэзээ ч «ойр» биш — хугацаагүйтэй
 * адил ард. Оролтыг өөрчлөхгүй.
 */
export function sortSaleRail<
  T extends { sale?: { maxPct: number; endsAt?: string | null } },
>(items: readonly T[], random = Math.random, now = Date.now()): T[] {
  const end = (x: T) => {
    const t = x.sale?.endsAt ? Date.parse(x.sale.endsAt) : NaN;
    return Number.isFinite(t) && t > now ? t : Number.POSITIVE_INFINITY;
  };
  const pct = (x: T) => x.sale?.maxPct ?? 0;
  // Эхлээд холиод тогтвортой эрэмбэлнэ — тэнцсэн нь холилтын дарааллаараа.
  return shuffle(items, random).sort((a, b) => {
    const ea = end(a);
    const eb = end(b);
    if (ea !== eb) return ea < eb ? -1 : 1;
    return pct(b) - pct(a);
  });
}

/**
 * «Шинээр ирсэн» rail (task 1): ус, бэлэн багц холилдож, үүссэн огноогоор
 * буурах (шинэ нь эхэнд), хамгийн ихдээ `size`. 13 дахь нь автоматаар гарна.
 * Огноо тэнцвэл ус түрүүлнэ (тогтвортой).
 */
export function newestRail(
  products: readonly ProductListItem[],
  collections: readonly CollectionCardData[],
  size: number,
): RailItem[] {
  const at = (it: RailItem) =>
    Date.parse(
      it.kind === "product" ? it.product.createdAt : it.collection.createdAt,
    ) || 0;
  return [...products.map(productItem), ...collections.map(collectionItem)]
    .map((it, i) => ({ it, i }))
    .sort((a, b) => at(b.it) - at(a.it) || a.i - b.i)
    .slice(0, size)
    .map(({ it }) => it);
}
