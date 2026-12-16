import type { ShopExtraListItem } from "../api";

export const EXTRA_SORTS = [
  "recommended",
  "price_asc",
  "price_desc",
  "remaining_desc",
] as const;
export type ExtraSort = (typeof EXTRA_SORTS)[number];

export const EXTRA_SORT_LABEL: Record<ExtraSort, string> = {
  // Каталогийнхтай ижил нэр (`CATALOG_SORT_OPTIONS`).
  recommended: "Үндсэн",
  price_asc: "Үнэ өсөхөөр",
  price_desc: "Үнэ буурахаар",
  // Зөвхөн «Үлдэгдэлтэй шил» табад — хэмжээгээр хурдан сонгоно. Шүүлт биш
  // эрэмбэ: ганц ширхэг шилний жагсаалтыг хоосолдоггүй.
  remaining_desc: "Их үлдэгдэлтэй нь",
};

const toOptions = (sorts: readonly ExtraSort[]) =>
  sorts.map((value) => ({ value, label: EXTRA_SORT_LABEL[value] }));

/** `CatalogSort`-ийн сонголт — бүтэн, хоосон шил. */
export const EXTRA_SORT_OPTIONS = toOptions([
  "recommended",
  "price_asc",
  "price_desc",
]);

/** «Үлдэгдэлтэй шил» — дээр нь үлдсэн ml-ээр. */
export const LEFTOVER_SORT_OPTIONS = toOptions([
  "recommended",
  "remaining_desc",
  "price_asc",
  "price_desc",
]);

/** `allowed`-д байхгүй утга (өөр табын эрэмбэ) «Үндсэн» рүү унана. */
export function parseExtraSort(
  v: unknown,
  allowed: readonly { value: ExtraSort }[] = EXTRA_SORT_OPTIONS,
): ExtraSort {
  return allowed.some((o) => o.value === v) ? (v as ExtraSort) : "recommended";
}

/**
 * «Шинэ эхэндээ» байхгүй (клиент, 2026-11-10): шил бүр ганц ширхэг шахуу,
 * «шинэ» гэх ойлголт хэрэглэгчид хамаагүй. «Санал болгох» нь админы
 * дарааллын дараа шинийг эхэнд тавьдаг хэвээр; хуучин `?sort=new` холбоос
 * «Санал болгох» руу унана.
 *
 * Дууссан бараа ямагт сүүлд — «Санал болгох» нь админы дараалал (`sort`).
 * Эх жагсаалтыг өөрчлөхгүй.
 */
export function sortExtras<
  T extends Pick<
    ShopExtraListItem,
    "soldOut" | "fromPrice" | "sort" | "createdAt" | "categorySort"
  > & { leftover: { remainingMl: number } | null },
>(items: readonly T[], sort: ExtraSort): T[] {
  const by: Record<ExtraSort, (a: T, b: T) => number> = {
    recommended: (a, b) =>
      a.categorySort - b.categorySort ||
      a.sort - b.sort ||
      b.createdAt.localeCompare(a.createdAt),
    price_asc: (a, b) => a.fromPrice - b.fromPrice,
    price_desc: (a, b) => b.fromPrice - a.fromPrice,
    remaining_desc: (a, b) =>
      (b.leftover?.remainingMl ?? 0) - (a.leftover?.remainingMl ?? 0) ||
      a.fromPrice - b.fromPrice,
  };
  return [...items].sort(
    (a, b) => Number(a.soldOut) - Number(b.soldOut) || by[sort](a, b),
  );
}
