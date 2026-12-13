import { matchesSearch } from "@/lib/search";
import { matchesTagGroup } from "@/features/products/tag-group";
import type { CatalogFilters } from "@/lib/types";
import type { Collection, CollectionCardData } from "./types";

/**
 * Каталогийн шүүлтүүрийг багцад үйлчлүүлнэ — ус, багц нэг дүрмээр шүүгдэнэ
 * (клиент, 2026-10: таг дээр гараад брэнд/үнэ сонгоход алга болдог байсан).
 *
 * - Хүйс: багцын хүйс (`gender` нь `expandGenders`-ээр өргөссөн байх ёстой).
 * - Брэнд / үнэрийн төрөл / улирал: багцад эдгээр байхгүй гэж үзнэ (клиент,
 *   2026-10-26) — аль нэгийг нь сонговол багц гарахгүй, зөвхөн ус.
 * - «Таг» бүлэг (арга хэмжээ, Онцлох, таг) дотроо OR (`matchesTagGroup`).
 * - Таг: автомат «Эрэлттэй»/«Шинэ». «Хямдрал»: хямдралын хувь > 0 бүхий
 *   БЭЛЭН багц (task 8.1, клиент 2026-11-17 — 2026-09-30-ны «багц
 *   хамаарахгүй» шийдвэр цуцлагдсан). Нүүрний «Хямдралтай» rail (2.1)
 *   үүнийг ашигладаггүй — тэнд багц орохгүй хэвээр.
 * - Үнэ: картанд харагддаг «-өөс» үнээр (ус ч `startingPrice`-аараа);
 *   дууссан багц `catalogPrice`-аар.
 * - Хэмжээ: тэр хэмжээгээр бүтэн багц авч болох бол.
 * - Хайлт: багцын нэр, гишүүдийн нэр, брэнд.
 * - Арга хэмжээ (`?event=`): тэр LIVE арга хэмжээнд орсон бэлэн багц (16.7);
 *   туг хаалттай бол `event` байхгүй → багц гарахгүй (өмнөх зан төлөв).
 * Дууссан багц ч усны адил гарна («Түр байхгүй»), эрэмбэд ард нь.
 */
export function filterCatalogCollections(
  all: readonly Collection[],
  f: CatalogFilters,
): Collection[] {
  return all.filter((c) => {
    // «Таг» бүлэг — дотроо OR (0194, `catalog_search`-тэй ижил). Арга
    // хэмжээ (16.7): LIVE event-д орсон багц (`Collection.event`).
    if (
      !matchesTagGroup(f, {
        tag: (t) => (t === "sale" ? isDiscountedBundle(c) : c.tags.includes(t)),
        featured: c.isFeatured,
        event: (slug) => c.event?.slug === slug,
      })
    )
      return false;
    if (f.gender?.length && !f.gender.includes(c.gender)) return false;
    if (f.brand?.length || f.family?.length || f.season?.length) return false;
    if (f.ml?.length && !c.availableMls.some((ml) => f.ml!.includes(ml)))
      return false;
    if (f.minPrice != null && catalogPrice(c) < f.minPrice) return false;
    if (f.maxPrice != null && catalogPrice(c) > f.maxPrice) return false;
    if (f.search) {
      const haystack = [
        c.name,
        ...c.members.flatMap((m) => [m.name, m.brand]),
      ].join(" ");
      if (!matchesSearch(haystack, f.search)) return false;
    }
    return true;
  });
}

/**
 * «Хямдрал» шүүлтүүрт орох багц: бэлэн багц, худалдаж авч болох хэмжээний
 * аль нэг нь хувьтай (`discountRange` нь боломжтой хэмжээгээр бодогддог).
 */
export function isDiscountedBundle(
  c: Pick<Collection, "type" | "discountRange">,
): boolean {
  return c.type === "base" && c.discountRange.max > 0;
}

/**
 * Үнийн шүүлт/эрэмбийн үнэ. Дууссан багцын `startingPrice` нь 0 — тэгвэл
 * хамгийн бага хэмжээний үнэ (ус ч дууссан үедээ идэвхтэй хэмжээний үнээр
 * эрэмбэлэгддэг, 0058 `catalog_facets`).
 */
export function catalogPrice(c: CollectionCardData): number {
  if (c.startingPrice > 0) return c.startingPrice;
  const prices = c.prices
    .filter((p) => !p.disabled)
    .map((p) => p.price)
    .filter((p) => p > 0);
  return prices.length ? Math.min(...prices) : 0;
}

/**
 * Каталогийн эрэмбийг (`sortProducts`-ийн толь) багцад хэрэглэнэ. Үнэ/нэрийн
 * эрэмбээс бусдад дууссан нь ард — эдгээрт багц эхний мөрүүдэд холилддог
 * (`mixCatalog`) тул «Түр байхгүй» багц жагсаалтын оройд гарах ёсгүй.
 */
export function sortCatalogCollections(
  cs: readonly Collection[],
  sort: CatalogFilters["sort"] = "new",
): Collection[] {
  const copy = [...cs];
  const byStock = (a: Collection, b: Collection) =>
    Number(a.soldOut) - Number(b.soldOut);
  const newest = (a: Collection, b: Collection) =>
    b.createdAt.localeCompare(a.createdAt);
  switch (sort) {
    case "price_asc":
      return copy.sort((a, b) => catalogPrice(a) - catalogPrice(b));
    case "price_desc":
      return copy.sort((a, b) => catalogPrice(b) - catalogPrice(a));
    case "name":
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case "discount":
      // Багцын хувиар (`discountRange.max`) — ус барааны хамгийн их хувиар.
      return copy.sort(
        (a, b) =>
          b.discountRange.max - a.discountRange.max ||
          byStock(a, b) ||
          newest(a, b),
      );
    case "popular":
      return copy.sort(
        (a, b) =>
          byStock(a, b) ||
          Number(b.tags.includes("hot")) - Number(a.tags.includes("hot")) ||
          newest(a, b),
      );
    case "recommended": {
      const tier = (c: Collection) =>
        c.tags.includes("hot")
          ? 0
          : c.tags.includes("new")
            ? 1
            : c.isFeatured
              ? 2
              : 3;
      return copy.sort(
        (a, b) =>
          byStock(a, b) || tier(a) - tier(b) || a.name.localeCompare(b.name),
      );
    }
    default:
      return copy.sort((a, b) => byStock(a, b) || newest(a, b));
  }
}
