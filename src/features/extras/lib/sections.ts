import { normalizeSearchText } from "@/lib/search";
import type { ShopExtraCard } from "../types";
import { type BottleKind, bottleKind } from "./bottle-kind";

/**
 * Нэмэлт бараа дэлгүүрт ХОЁР хуудсанд хуваагдана (2026-12 UX шинэчлэл):
 *
 *   bottles «Бүтэн шил» (`/bottles`) — нээгээгүй, лацтай шил. Үнэртэн
 *           өөрөө тул брэнд, хүйс, хайлтаар.
 *   extras  «Нэмэлт бараа» (`/extras`) — гурван таб: «Дагалдах хэрэгсэл»
 *           (бэлгийн сав, грамын сав, шприц), «Хоосон шил», «Үлдэгдэлтэй шил».
 *
 * Ангилал/горимоос гарна — schema-д хуудасны багана байхгүй. Шинэ ангилал
 * `bottleKind`-д ороогүй л бол «Дагалдах хэрэгсэл» табад унана.
 */
export type ExtraSection = "bottles" | "extras";

export const EXTRA_SECTION: Record<
  ExtraSection,
  { href: string; title: string; hint: string }
> = {
  bottles: {
    href: "/bottles",
    title: "Бүтэн үнэртэн",
    hint: "Нээгээгүй, лацтай шинэ үнэртэн",
  },
  extras: {
    href: "/extras",
    title: "Нэмэлт бараа",
    hint: "Дагалдах хэрэгсэл, хоосон болон үлдэгдэлтэй шил",
  },
};

export function extraSection(
  card: Pick<ShopExtraCard, "categorySlug" | "mode">,
): ExtraSection {
  return bottleKind(card.categorySlug, card.mode) === "sealed"
    ? "bottles"
    : "extras";
}

/**
 * «Энэ үнэрийн шил» зэрэг холимог жагсаалтын дараалал — бүтэн шил үнэ
 * цэнээрээ эхэнд, хоосон шил сүүлд.
 */
export const BOTTLE_ORDER: readonly BottleKind[] = [
  "sealed",
  "leftover",
  "empty",
];

/** Холимог жагсаалт дахь (нүүр, үнэртний хуудас) картын төрлийн badge. */
export const BOTTLE_BADGE: Record<BottleKind, string> = {
  sealed: "Бүтэн",
  leftover: "Үлдэгдэлтэй",
  empty: "Хоосон",
};

/** «Нэмэлт бараа» хуудасны таб (`?type=`). */
export type ExtrasTab = "accessories" | "empty" | "leftover";

/** Дэлгэцийн дараалал. Эхнийх нь өгөгдмөл (URL-д `type` бичигдэхгүй). */
export const EXTRAS_TABS: readonly ExtrasTab[] = [
  "accessories",
  "empty",
  "leftover",
];

export const EXTRAS_TAB_LABEL: Record<ExtrasTab, string> = {
  accessories: "Дагалдах хэрэгсэл",
  empty: "Хоосон шил",
  leftover: "Үлдэгдэлтэй шил",
};

/** Утсан дээр гурван таб тэнцүү өргөнтэй — урт нэр багтахгүй. */
export const EXTRAS_TAB_SHORT: Record<ExtrasTab, string> = {
  accessories: "Хэрэгсэл",
  empty: "Хоосон шил",
  leftover: "Үлдэгдэлтэй",
};

/** Бүтэн шил «Нэмэлт бараа»-нд орохгүй — null. */
export function extrasTab(
  card: Pick<ShopExtraCard, "categorySlug" | "mode">,
): ExtrasTab | null {
  const kind = bottleKind(card.categorySlug, card.mode);
  if (kind === "sealed") return null;
  return kind ?? "accessories";
}

export function isExtrasTab(v: unknown): v is ExtrasTab {
  return (EXTRAS_TABS as readonly unknown[]).includes(v);
}

export function countExtrasTabs(
  items: readonly Pick<ShopExtraCard, "categorySlug" | "mode">[],
): Record<ExtrasTab, number> {
  const counts: Record<ExtrasTab, number> = {
    accessories: 0,
    empty: 0,
    leftover: 0,
  };
  for (const i of items) {
    const tab = extrasTab(i);
    if (tab) counts[tab]++;
  }
  return counts;
}

/**
 * URL-ийн таб (хоосон ч гэсэн — гурван таб үргэлж харагдана); байхгүй/буруу
 * бол бараатай эхний таб. Нэг ч бараагүй бол null (хуудасны хоосон төлөв).
 */
export function resolveExtrasTab(
  requested: string | null,
  counts: Record<ExtrasTab, number>,
): ExtrasTab | null {
  if (EXTRAS_TABS.every((t) => counts[t] === 0)) return null;
  if (isExtrasTab(requested)) return requested;
  return EXTRAS_TABS.find((t) => counts[t] > 0) ?? null;
}

/** Таб бүрийн дэлгэрэнгүй хаяг (breadcrumb, хуучин холбоос). */
export function extrasTabHref(tab: ExtrasTab): string {
  return tab === EXTRAS_TABS[0]
    ? EXTRA_SECTION.extras.href
    : `${EXTRA_SECTION.extras.href}?type=${tab}`;
}

/** Брэнд + тоо, олноос цөөн рүү (тэнцвэл үсгээр) — chip мөр, sidebar. */
export function brandCounts(
  items: readonly Pick<ShopExtraCard, "perfume">[],
): { brand: string; count: number }[] {
  const out = new Map<string, number>();
  for (const i of items) {
    const b = i.perfume?.brand;
    if (b) out.set(b, (out.get(b) ?? 0) + 1);
  }
  return [...out]
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => b.count - a.count || a.brand.localeCompare(b.brand));
}

/**
 * Шилний эх үнэртний шинж (0176 `extras_bottle_facets`). Дэлгүүрт зөвхөн
 * «Бүтэн шил»-ийн хүйсээр шүүнэ — улирал, үнэрийн төрөл, үнийн муж нь
 * шилний жагсаалтад хоосон илэрц үүсгэдэг тул хасагдсан (2026-12 UX).
 */
export interface BottleFacets {
  gender: string | null;
  families: string[];
  seasons: string[];
}

/**
 * Шилний шүүлт — URL нь каталогийнхтай ижил түлхүүр: `brand`, `gender`
 * (таслалаар), `q`, `stock=1`. Хуучин холбоосын `family`, `season`,
 * `minPrice`, `maxPrice` тоологдохгүй.
 */
export interface BottleFilters {
  brands: string[];
  genders: string[];
  q: string;
  inStock: boolean;
}

/** Хуудсанд харагдахгүй ч URL-д үлдэж болох хуучин түлхүүр — цэвэрлэхэд. */
export const LEGACY_FILTER_KEYS = [
  "family",
  "season",
  "minPrice",
  "maxPrice",
] as const;

export function parseBottleFilters(params: URLSearchParams): BottleFilters {
  const list = (k: string) => (params.get(k) ?? "").split(",").filter(Boolean);
  return {
    brands: list("brand"),
    genders: list("gender"),
    q: (params.get("q") ?? "").trim(),
    inStock: params.get("stock") === "1",
  };
}

export function hasBottleFilter(f: BottleFilters): boolean {
  return f.brands.length > 0 || f.genders.length > 0 || f.q !== "" || f.inStock;
}

export function filterBottles<
  T extends Pick<ShopExtraCard, "name" | "perfume" | "soldOut"> & {
    facets?: BottleFacets | null;
  },
>(items: readonly T[], f: BottleFilters): T[] {
  const q = normalizeSearchText(f.q);
  return items.filter((e) => {
    const gender = e.facets?.gender;
    return (
      (f.brands.length === 0 ||
        (e.perfume != null && f.brands.includes(e.perfume.brand))) &&
      (f.genders.length === 0 ||
        (gender != null && f.genders.includes(gender))) &&
      (!f.inStock || !e.soldOut) &&
      (!q ||
        normalizeSearchText(
          [e.name, e.perfume?.brand, e.perfume?.name].filter(Boolean).join(" "),
        ).includes(q))
    );
  });
}

/**
 * Хуучин `/catalog?tab=extras&cat=…` (мөн `/extras?cat=…`, next.config-ийн
 * redirect) холбоосын шинэ хаяг. «Шилтэй ус» → «Бүтэн шил», хоосон шил →
 * «Нэмэлт бараа»-ны «Хоосон шил» таб, бусад нь «Дагалдах хэрэгсэл» таб.
 * `q`, `sort`, `stock` шилний жагсаалтад дагана.
 */
export function legacyExtrasHref(
  params: Record<string, string | string[] | undefined>,
): string {
  const one = (k: string) => {
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const cats = (one("cat") ?? "").split(",").filter(Boolean);
  const only = cats.length === 1 ? cats[0] : null;
  const next = new URLSearchParams();
  let base: string = EXTRA_SECTION.extras.href;
  if (only === "bottled") base = EXTRA_SECTION.bottles.href;
  else if (only === "empty-bottle") next.set("type", "empty");
  if (only === "bottled" || only === "empty-bottle") {
    for (const k of ["q", "sort", "stock"]) {
      const v = one(k);
      if (v) next.set(k, v);
    }
  }
  return `${base}${next.size ? `?${next}` : ""}`;
}
