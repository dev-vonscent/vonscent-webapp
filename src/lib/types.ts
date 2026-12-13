import type {
  Concentration,
  Gender,
  ScentFamily,
  Season,
  Sillage,
  TagKind,
} from "@/db/types";
import type { CardSalePrice, SaleSummary } from "@/features/products/sale";

/** A priced decant size for a product. */
export interface Variant {
  id: string;
  ml: number;
  /**
   * Effective charged price in integer ₮ — the discounted figure when the
   * admin set one, else the base price (0054). Everything that charges,
   * sums or reports money uses this.
   */
  price: number;
  /**
   * The admin's base price (`product_variants.price`). Equal to `price` when
   * the size is not discounted; higher when it is, and then it is the
   * crossed-out figure the storefront shows.
   */
  basePrice: number;
  /**
   * Энэ үнийг тогтоож буй арга хэмжээний нэр (`Black Friday`, 0189). Гар
   * хямдрал эсвэл хямдралгүй бол null — задаргаанд гар хямдрал «Хямдрал»
   * гэж нэгтгэгдэнэ. Нэртэй хямдралын нэр энд ХЭЗЭЭ Ч ирэхгүй.
   */
  saleLabel?: string | null;
  isActive: boolean;
  /**
   * Can this size actually be filled from the remaining source ml?
   * (requirement_fb.md: "сав нь дууссан тохиолдолд 20мл-ийг идэвхгүй болгох").
   * A size the admin left active still sells out on its own once the bottle
   * can no longer cover it.
   */
  inStock: boolean;
  /**
   * Хоосон савны түгжээ (0095): тухайн барааны ӨНГӨ (хүйс) × хэмжээний сав
   * дууссан эсэх. `bottle_override`-оор чөлөөлсөн мөрөнд `false` — тэр
   * тохиолдолд өөр өнгийн саванд цутгахыг админ зөвшөөрсөн байна.
   */
  bottleLocked: boolean;
  /**
   * Энэ хэмжээг ӨНӨӨДӨР худалдан авч болох уу — `isActive && inStock &&
   * !bottleLocked`. Гурван шалтгааныг дуудагч бүрт `&&`-ээр холбохын оронд
   * энд нэг удаа бодов (SQL талын `variant_sellable()`-ийн толь).
   */
  sellable: boolean;
  /**
   * Яагаад авах боломжгүй вэ. Хэрэглэгчид бүгд нэг стандарт «Дууссан»
   * (`SOLD_OUT_NOTE`) — шалтгаан нь дотоод логикт (`stock`, сав түр
   * байхгүй `bottle`, админ хаасан `inactive`).
   */
  unavailableReason: null | "inactive" | "stock" | "bottle";
  /**
   * Энэ хэмжээний одоогийн хямдрал дуусах мөч (ISO, exclusive) — барааны
   * дэлгэрэнгүйн тоолуур (task 2.6). `saleEndsAt()`-ийн дүрмээр (арга
   * хэмжээ давамгайлна, дууссан/эхлээгүй `sale_price` эх үүсвэр биш).
   * Хямдралгүй / хугацаагүй бол null; туг `sale_display` хаалттай эсвэл
   * каталогийн жагсаалтад байхгүй (undefined).
   */
  saleEndsAt?: string | null;
}

export interface ProductImage {
  url: string;
  alt: string;
  /** Тайрахгүй, бүтнээр нь харуулах (савны зураг) — ProductGallery. */
  contain?: boolean;
  /**
   * Тунгалаг фонтой, 4:5 canvas-д ёроолоор тэгшилсэн хувилбар (0206,
   * `normalizePackshot`). Зөвхөн туг `packshot_cutout` нээлттэй үед харуулна.
   */
  cutoutUrl?: string | null;
}

/** Compact shape used in catalog grids and home rails. */
export interface ProductListItem {
  id: string;
  slug: string;
  name: string;
  brand: string;
  gender: Gender;
  concentration: Concentration;
  /** Admin-assigned scent families (slugs from `scent_families`). */
  scentFamilies: ScentFamily[];
  /** Seasons this scent suits; empty = unspecified, "all" = year-round. */
  seasons: Season[];
  image: ProductImage | null;
  /** Lowest active variant price — discounts included (display "from …"). */
  startingPrice: number;
  /**
   * Base price of the same size `startingPrice` came from (0054). Greater than
   * `startingPrice` only when that size is discounted, which is exactly when a
   * card shows a crossed-out price. No percent is ever shown (backlog B4).
   */
  startingBasePrice: number;
  tags: TagKind[];
  /** Админы «Онцлох» тэмдэг (0055) — нүүрийн онцлох хэсэг үүгээр бүрдэнэ. */
  isFeatured: boolean;
  soldOut: boolean;
  ratingAvg: number;
  ratingCount: number;
  /**
   * «Шинэ» эрэмбийн огноо: худалдаанд гарсан мөч (0125 `launched_at`), хэзээ ч
   * гараагүй бол үүссэн мөч. Зөвхөн эрэмбэлэхэд — огноо болгон харуулдаггүй.
   */
  createdAt: string;
  /**
   * «Тун удахгүй» (0125): харагдана, үнэ нь мэдэгдэнэ, захиалж болохгүй.
   * Ийм бараанд `soldOut` нь мөн true (нэг ч хэмжээ зарагдахгүй) — энэ
   * талбарыг мэдэхгүй уншигч зарагдахгүй бараа гэж зөв ойлгоно. Харуулах
   * газрууд «Дууссан»-ы оронд «Тун удахгүй» гэж бичнэ.
   */
  comingSoon?: boolean;
  /**
   * Хямдралын товч (task 2.2, 2.4) — `sale` тагтай бараанд л. Картын
   * «Хямдралтай 10–30%» ба тоолуур. Server тооцоолно (`getCatalog`).
   */
  sale?: SaleSummary;
  /**
   * Картын үнийн хэмжээ (task 2.5, `cardSalePrice`): хямдарсан хэмжээ
   * байвал хамгийн их хувьтай нь. Байхгүй бол карт `startingPrice`-ийг
   * харуулна.
   */
  cardPrice?: CardSalePrice;
}

/** Full product detail page payload. */
export interface ProductDetail extends ProductListItem {
  /**
   * Үнэр хэр хол мэдрэгдэх вэ (0078) — админы тохируулсан утга. Quiz-ийн
   * эрчмийн тэнхлэг үүнийг уншина; каталогийн жагсаалтад хэрэггүй тул
   * `catalog_items` харагдац дээр нэмээгүй.
   */
  sillage: Sillage;
  /**
   * Үнэр барилт (0083) — «4-6 цаг» гэх мэт админы гараар бичсэн текст.
   * Хоосон бол админ хараахан бичээгүй: дэлгүүр мөрийг огт харуулахгүй.
   */
  longevity: string;
  /**
   * Үнэрийн тархалт (projection, 0224) — арьснаас хэр хол мэдрэгдэх; дэлгүүрт
   * «Үнэр тархах зай». Чөлөөт текст, хоосон бол мөр харагдахгүй.
   */
  projection: string;
  /** Four-part description (0022) — any part may be empty. */
  description: string;
  notesDescription: string;
  usageDescription: string;
  notesTop: string[];
  notesHeart: string[];
  notesBase: string[];
  originCountry: string | null;
  releaseYear: number | null;
  images: ProductImage[];
  variants: Variant[];
  /** Available source ml (on_hand - reserved). */
  availableMl: number;
  bottleMl: number;
  /** Free-form internal tag names (0035) — search fodder, never badges. */
  customTags: string[];
  /** Matching slugs (stable ids) — quiz weights and similarity match on these. */
  customTagSlugs: string[];
  /** «Тун удахгүй» үеийн ойролцоо хугацаа, ж: «10-р сарын сүүлээр» (0125). */
  comingSoonNote?: string | null;
}

/** One row of the admin-managed scent family taxonomy. */
export interface ScentFamilyOption {
  slug: string;
  label: string;
  iconUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  /**
   * ISO огноо. Админ дүрсгүй мөрийг «AI үүсгэж байна» гэж таних цорын ганц
   * дохио — үүсэлт нь хүсэлтийн араас явдаг тул төлөв хадгалдаг хүснэгт
   * байхгүй (scent-family-manager.tsx).
   */
  createdAt: string;
}

/**
 * One row of the admin-managed brand list (0050_brands.sql).
 *
 * `name` is the string that lands on `products.brand` and is displayed
 * everywhere; the row exists so the name has one owner and can carry a logo.
 */
export interface BrandOption {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

/**
 * One row of the admin-managed concentration list (0085_concentrations.sql).
 *
 * `code` is what `products.concentration` stores and what the product page
 * shows; `label` is the long form («Eau de Parfum») and may be empty.
 */
export interface ConcentrationOption {
  id: string;
  code: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CatalogFilters {
  brand?: string[];
  gender?: Gender[];
  family?: ScentFamily[];
  season?: Season[];
  tags?: TagKind[];
  /** Зөвхөн «Онцлох» гэж тэмдэглэсэн бараа. */
  featured?: boolean;
  /** «Төрөл»: зөвхөн ус эсвэл зөвхөн багц; хоосон бол хоёулаа холилдоно. */
  kind?: "perfume" | "bundle";
  /** Зөвхөн эдгээр id — нүүрийн эрэмбэлэгдсэн жагсаалт, хүслийн жагсаалт. */
  ids?: string[];
  /**
   * Арга хэмжээний slug (`?event=black-friday`, 0181) — зөвхөн LIVE үеийн
   * гишүүд. Ус л; багц хамаарахгүй.
   */
  event?: string;
  ml?: number[];
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  /**
   * `featured` нь URL-аас ирдэггүй, зөвхөн дотоод хэрэглээ: дууссан барааг
   * ард нь, үлдсэнийг шинэ нь түрүүлж (нүүрийн «Онцлох» хэсэг).
   */
  sort?:
    | "recommended"
    | "new"
    | "price_asc"
    | "price_desc"
    | "name"
    | "popular"
    /** «Хямдрал: их → бага» (task 2.7) — барааны хамгийн их хувиар. */
    | "discount"
    | "featured";
  page?: number;
  perPage?: number;
}

export interface CatalogResult {
  items: ProductListItem[];
  total: number;
  page: number;
  perPage: number;
}
