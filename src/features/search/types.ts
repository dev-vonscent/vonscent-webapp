/** Глобал хайлтын үр дүнгийн төрлүүд (backlog H1). */
export const SEARCH_KINDS = [
  "product",
  "collection",
  "extra",
  "post",
  "brand",
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

/** Төрөл бүрийн бүлгийн гарчиг — үр дүн бүлэглэж харагдана (H1.4). */
export const SEARCH_KIND_LABEL: Record<SearchKind, string> = {
  product: "Үнэртэн",
  collection: "Багц",
  // 0148 — туг `extras_shop` хаалттай үед RPC энэ төрлийг буцаадаггүй.
  extra: "Нэмэлт бараа",
  post: "Нийтлэл",
  brand: "Брэнд",
};

/** Нэг илэрц — дөрвөн төрөл нэг л хэлбэрт багтана. */
export interface SearchHit {
  kind: SearchKind;
  id: string;
  /** Дарахад очих зам. */
  href: string;
  title: string;
  /** Барааны брэнд, нийтлэлийн ангилал — байхгүй бол null. */
  subtitle: string | null;
  imageUrl: string | null;
  /** Барааны cutout (0207, туг `packshot_cutout` — UI шийднэ). */
  cutoutUrl?: string | null;
  /** Бараа, нэмэлт бараа: «-аас эхлэх» үнэ (₮). */
  price: number | null;
  soldOut: boolean;
  /** Багцын гишүүдийн тоо, брэндийн барааны тоо. */
  itemCount: number | null;
  /** Зөвхөн багц: эхний 4 гишүүний зураг — жижиг «савны зурвас» болно. */
  memberImages: string[] | null;
}

/** Төрлөөр нь бүлэглэсэн үр дүн — UI SEARCH_KINDS дарааллаар харуулна. */
export type SearchResults = Record<SearchKind, SearchHit[]>;

export const EMPTY_SEARCH_RESULTS: SearchResults = {
  product: [],
  collection: [],
  extra: [],
  post: [],
  brand: [],
};

export function totalHits(results: SearchResults): number {
  return SEARCH_KINDS.reduce((n, k) => n + results[k].length, 0);
}
