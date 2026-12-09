import type { CatalogFilters } from "@/lib/types";
import { parseEventSlug } from "@/lib/validators/sale-event";
import type { Gender, ScentFamily, Season, TagKind } from "@/db/types";
import {
  DEFAULT_CATALOG_SORT,
  GENDERS,
  ML_SIZES,
  SEASONS,
} from "@/lib/constants";

type Params = Record<string, string | string[] | undefined>;

function list(v: string | string[] | undefined): string[] {
  if (!v) return [];
  const arr = Array.isArray(v) ? v : v.split(",");
  return arr.map((s) => s.trim()).filter(Boolean);
}

const TAGS: TagKind[] = ["new", "hot", "sale"];
const SORTS = [
  "recommended",
  "new",
  "price_asc",
  "price_desc",
  "discount",
] as const;
// «Нэрээр», «Эрэлттэй» жагсаалтаас хасагдсан (клиент, 2026-12) — хуучин
// `?sort=name|popular` холбоос «Үндсэн» рүү унана (сонголт хоосон харагдахгүй).

/**
 * Parse Next.js searchParams into typed catalog filters.
 *
 * `bundleEvents` — туг `sale_events` + `sale_event_bundles` нээлттэй (16.7):
 * «Багц» таб дээр ч `?event=` хадгалагдаж тэр арга хэмжээний багцыг шүүнэ.
 * Хаалттай (өгөгдмөл) бол өмнөх шигээ «Багц» дээр хаягдана.
 */
export function parseFilters(
  params: Params,
  opts: { bundleEvents?: boolean } = {},
): CatalogFilters {
  const gender = list(params.gender).filter((g): g is Gender =>
    (GENDERS as readonly string[]).includes(g),
  );
  // Families are admin-managed slugs, so there is no closed list to validate
  // against here — accept anything slug-shaped; an unknown slug simply matches
  // no products.
  const family = list(params.family).filter((f): f is ScentFamily =>
    /^[a-z0-9-]+$/.test(f),
  );
  const season = list(params.season).filter((s): s is Season =>
    (SEASONS as readonly string[]).includes(s),
  );
  const tags = list(params.tags).filter((t): t is TagKind =>
    TAGS.includes(t as TagKind),
  );
  // `featured=1` — нүүрийн «Онцлох» хэсгийн «Бүгд» холбоос (backlog C2).
  const featuredRaw = Array.isArray(params.featured)
    ? params.featured[0]
    : params.featured;
  const featured = featuredRaw === "1" || featuredRaw === "true";
  const kindRaw = Array.isArray(params.kind) ? params.kind[0] : params.kind;
  const kind =
    kindRaw === "perfume" || kindRaw === "bundle" ? kindRaw : undefined;
  const ml = list(params.ml)
    .map(Number)
    .filter((n) => (ML_SIZES as readonly number[]).includes(n));

  const sortRaw =
    typeof params.sort === "string" ? params.sort : DEFAULT_CATALOG_SORT;
  const sort = (SORTS as readonly string[]).includes(sortRaw)
    ? (sortRaw as CatalogFilters["sort"])
    : DEFAULT_CATALOG_SORT;

  const num = (v: string | string[] | undefined) => {
    const n = Number(Array.isArray(v) ? v[0] : v);
    return Number.isFinite(n) ? n : undefined;
  };

  // Багцад брэнд / үнэрийн төрөл / улирал байхгүй — «Багц» дээр эдгээр
  // шүүлтүүр нуугддаг тул хуучин холбоосоор ирсэн утга жагсаалтыг хоосолж,
  // арилгах товчгүй үлдэх ёсгүй.
  const bundle = kind === "bundle";

  return {
    brand: bundle ? [] : list(params.brand),
    gender,
    family: bundle ? [] : family,
    season: bundle ? [] : season,
    tags,
    featured: featured || undefined,
    // Арга хэмжээ: «Багц» таб дээр зөвхөн туг нээлттэй үед (16.7).
    event:
      bundle && !opts.bundleEvents ? undefined : parseEventSlug(params.event),
    kind,
    ml,
    minPrice: num(params.minPrice),
    maxPrice: num(params.maxPrice),
    search: typeof params.q === "string" ? params.q : undefined,
    sort,
    page: Math.max(1, num(params.page) ?? 1),
  };
}
