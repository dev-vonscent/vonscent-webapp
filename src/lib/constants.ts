/**
 * Centralized magic values (development.md §7.7).
 */

export const SITE = {
  name: "vonscent",
  domain: "vonscent.mn",
  // Canonical host — vonscent.mn 308-redirects here, so every absolute URL
  // (canonical, og:url, JSON-LD) points at www to avoid a redirect hop.
  url: "https://www.vonscent.mn",
  description:
    "Дэлхийн шилдэг оригинал үнэртнүүдийг 2, 5, 10, 20 мл-ээр туршиж, өөрийн үнэрээ олоорой",
  tagline: "Үнэрээ ол",
  /**
   * Нүүр хуудсыг Messenger/Telegram-д хуваалцахад гарах гарчиг, тайлбар.
   * Брэндийн нэрийг давтахгүй — og:site_name/домэйн, зураг дээрх лого
   * аль хэдийн харуулна. `<title>` нь «Von Scent — Үнэрээ ол» хэвээр (SEO).
   */
  share: {
    title: "Үнэрээ ол — оригинал үнэртэн 2 мл-ээс",
    description:
      "Бүтэн сав авахаасаа өмнө 2, 5, 10, 20 мл-ээр туршаад, өөрт тохирох үнэрээ сонгоорой.",
  },
  /**
   * Брэндийн бичигдэх нэр — Facebook хуудасны нэртэй ижил (клиент, 2026-09 UG).
   * Хайлтад харагдах бүх газарт (title, og:site_name, JSON-LD) үүнийг
   * хэрэглэнэ: зөвхөн «vonscent» гэж бичвэл Google «von scent» (зайтай)
   * хайлтыг сайттай холбодоггүй. Лого/UI дахь жижиг «vonscent» нь `name`.
   */
  brandName: "Von Scent",
  /** JSON-LD `alternateName` — Google-ийн site name-д хувилбар болгон өгнө. */
  alternateNames: ["vonscent", "VonScent", "vonscent.mn"],
  /**
   * Сайтын ерөнхий share зураг (og:image) — линк Messenger/Facebook-д
   * илгээхэд, Google-ийн thumbnail-д гарна. `public/`-д байрлах, вэб дээр
   * хаана ч харагддаггүй тусгай зураг; 1200×630 (1.91:1).
   */
  ogImage: { url: "/og-share.jpg", width: 1200, height: 630 },
  /**
   * `ogImage`-ийн 1:1 хос — Google хайлтын дөрвөлжин thumbnail-д зориулсан,
   * нүүр хуудасны JSON-LD `primaryImageOfPage`. Мөн вэб дээр харагддаггүй.
   */
  searchImage: { url: "/og-share-square.jpg", width: 1200, height: 1200 },
} as const;

/**
 * The ml decant sizes the store sells — the complete list. 2ml is the sample
 * size, an ordinary purchasable tier like the rest (client decision, see
 * docs/analysis/questions.md №1); the admin prices each size per product and
 * leaves a size inactive where it makes no sense. The DB enforces the same
 * closed set (0031b_sample_tier_back.sql).
 */
export const ML_SIZES = [2, 5, 10, 20] as const;
export type MlSize = (typeof ML_SIZES)[number];

/**
 * Bundles price over every size the shop sells — 2ml is an ordinary tier, so a
 * bundle can be built out of 2ml decants too (client decision).
 */
export const BUNDLE_ML_SIZES = ML_SIZES;

/**
 * «≈ N цацалт» — нүүрний decant visualizer ба хэмжээ сонгогчийн карт
 * (task 15) дээр харуулах ойролцоо тоо.
 * 1мл ≈ 15 шүршилт (клиентийн тоо: 2/5/10/20мл → 30/75/150/300) —
 * маркетингийн тооцоо, захиалга/үнэд оролцохгүй.
 */
export const SPRAYS_PER_ML = 15;

/**
 * FAQ-ийн тогтмол ангилал (клиент, 2026-09 UG) — нийтийн FAQ хуудас ийм
 * дарааллаар бүлэглэнэ. Админы «Ангилал» нь чөлөөт текст биш select, API нь
 * Zod enum-оор шалгана (`lib/validators/faq.ts`).
 */
export const FAQ_CATEGORIES = [
  "Decant гэж юу вэ",
  "Хэмжээ ба багц",
  "Захиалга ба төлбөр",
  "Хүргэлт",
  "Цуцлалт ба буцаалт",
  "V point ба бэлэг",
] as const;
export type FaqCategory = (typeof FAQ_CATEGORIES)[number];

/**
 * Сурталчилгааны popup-ийн зар хэнд харагдах вэ. «Бүртгүүлээд купон аваарай»
 * мэтийг нэвтэрсэн хэрэглэгчид харуулбал дарахад middleware нүүр рүү буцаадаг
 * тул зарыг зочин / гишүүнээр ялгана. Хадгалагдсан хуучин зар = `all`.
 */
export const POPUP_AUDIENCES = {
  all: "Бүгд",
  guests: "Зөвхөн зочин",
  members: "Зөвхөн нэвтэрсэн",
} as const;
export type PopupAudience = keyof typeof POPUP_AUDIENCES;

/**
 * Хэмжээ сонгогчийн ДООР, сонгосон хэмжээнээс хамаарч гарах нэг мөр
 * (task 15, клиентийн текст 2026-12-09). Хэрэглэгчид яг ингэж харагдана.
 * Цацалтын тоо хэмжээний карт дээр байгаа тул энд давтахгүй.
 * 2ml нь sample биш, энгийн хэмжээ.
 */
export const SIZE_HINTS: Record<MlSize, string> = {
  2: "Бага зардлаар шинэ үнэр туршиж үзэх",
  5: "Халаасанд багтах, авч явахад тохиромжтой",
  10: "Аялал зугаалга, урт хугацааны хэрэглээ",
  // 20ml-ийн 1ml-ийн үнэ бүх зарах хэмжээнээс бага/тэнцүү үед л.
  20: "Хамгийн хямд, хамгийн хэмнэлттэй сонголт",
};

/** Бэлэн багцын 2ml — олон үнэр тул олон тоогоор. */
export const SIZE_HINT_TRIAL_BUNDLE = "Бага зардлаар шинэ үнэрүүд туршиж үзэх";

/**
 * 20ml-ийн 1ml-ийн үнэ (одоогийн бодит үнээр) бусад зарах хэмжээнээс бага
 * БИШ үед «хамгийн хямдаар» гэвэл худал — оронд нь энэ.
 */
export const SIZE_HINT_LARGEST = "Дуртай үнэртнээ удаан хэрэглэ";

/**
 * «Шинэ» таг автомат: хамгийн сүүлд ХУДАЛДААНД ГАРСАН (`launched_at`, 0125)
 * ийм тооны идэвхтэй ус. Шинэ ус гарахад хамгийн хуучин нь гарна. DB дээр
 * `refresh_new_tag()` (0100, 0125) ижил тоогоор ажилладаг тул хоёуланг нь
 * зэрэг сольно.
 */
export const NEW_PRODUCTS_COUNT = 12;

/**
 * Барааны амьдралын мөчлөг (`products.status`, 0125). `is_active` нь
 * `status === "active"`-тай DB-ийн trigger-ээр үргэлж тэнцүү.
 *
 *   hidden      — сайтад огт харагдахгүй;
 *   coming_soon — барааны хуудас, нүүрний «Тун удахгүй» хэсэгт харагдана,
 *                 захиалж болохгүй. Зөвхөн хэзээ ч худалдаанд гарч байгаагүй
 *                 бараа (`launched_at` хоосон) энэ төлөвт орж чадна;
 *   active      — зарагдана.
 */
export const PRODUCT_STATUSES = ["hidden", "coming_soon", "active"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  hidden: "Нуусан",
  coming_soon: "Тун удахгүй",
  active: "Идэвхтэй",
};

/** «Тун удахгүй» үеийн ойролцоо хугацааны текстийн дээд урт (DB check-тэй ижил). */
export const COMING_SOON_NOTE_MAX = 120;

/**
 * Каталогийн анхны эрэмбэ: `sort` параметргүй URL. Энэ утгыг сонгоход URL-аас
 * `sort` хасагдана. «Санал болгох» = Эрэлттэй → Шинэ → Онцлох → бусад (0115).
 */
export const DEFAULT_CATALOG_SORT = "recommended";

/**
 * Каталогийн нэг ачаалалт (эхний серверийн render ба доош гүйлгэх бүр).
 * 24 нь 2/3/4 баганын аль алинд нь хуваагддаг тул ачаалал бүрийн заагт хоосон
 * нүд үлдэхгүй.
 */
export const CATALOG_PAGE_SIZE = 24;

/**
 * Каталогийн «Эрэлттэй»/«Шинэ» эрэмбэд ийм тооны ус тутамд нэг багц
 * (`sprinkle`). 1:1 ээлжлэхэд каталог тал нь багц мэт харагдаж байв
 * (клиент, 2026-12). 4 нь 2 баганад багцыг зүүн/баруун ээлжлүүлнэ.
 */
export const CATALOG_BUNDLE_EVERY = 4;

/**
 * «Эрэлттэй» таг автомат: төлөгдсөн захиалгаар хамгийн их зарагдсан ийм тооны
 * идэвхтэй ус. DB дээр `hot_product_ids()` (0101_auto_hot_tag.sql) ижил
 * тоогоор ажилладаг.
 */
export const HOT_PRODUCTS_COUNT = 12;

/**
 * Багцын «Шинэ» / «Эрэлттэй» таг автомат (админ тавихаа больсон): хамгийн
 * сүүлд нэмэгдсэн / төлөгдсөн захиалгаар хамгийн их зарагдсан ийм тооны
 * идэвхтэй багц (0122).
 *
 * «Шинэ» нь хамгийн сүүлийн 3 багц (клиент, 2026-10): «Шинээр ирсэн» rail
 * 9 ус + 3 багц, 4 дэх шинэ багц нь «Шинэ»-ээс хасагдана.
 */
export const NEW_COLLECTIONS_COUNT = 3;
export const HOT_COLLECTIONS_COUNT = 6;

/**
 * Нүүрний «Эрэлттэй» rail-ийн багцын тоо — 12 нүднээс 9 ус + 3 багц
 * (клиент, 2026-10). Зарагдсан багц дутвал бусдаас санамсаргүй нөхнө.
 */
export const HOT_RAIL_COLLECTIONS = 3;

/**
 * Нүүрний «Хямдралтай» rail (task 2.1) — эрэмбэлэхээс өмнө уншиж авах
 * хямдралтай усны дээд тоо (rail өөрөө 12). Дуусах мөчөөр эрэмбэлдэг тул
 * бүгдийг нь авах ёстой; каталог ~100 ус.
 */
export const SALE_RAIL_POOL = 200;

/**
 * Хямдралын тоолуур (task 2.2) энэ хугацаанаас бага үлдсэн үед л улаан
 * (`text-destructive`); түүнээс өмнө саармаг (`text-muted-foreground`) — олон
 * карт зэрэг улаанаар гүйж алдааны мессеж шиг харагдахгүй.
 */
export const SALE_COUNTDOWN_URGENT_MS = 24 * 60 * 60 * 1000;

/**
 * «Онцлох» — ус, багц нийлээд хамгийн ихдээ ийм тоо (0144_featured_rolling).
 * Хэтэрвэл хамгийн эрт онцлох болсон нь DB-д автоматаар хасагдана — SQL-ийн
 * `offset 12`-тэй ижил байх ёстой.
 */
export const FEATURED_LIMIT = 12;

/** Size a fresh bundle starts on — the smallest (2ml) tier. */
export const DEFAULT_BUNDLE_ML = 2;

/**
 * Reserve hold (minutes) for orders awaiting payment before auto-release.
 *
 * 30 биш 35: `release_expired_reserves` (pg_cron, 5 минут тутам) нь захиалгыг
 * QPay-ээс асуулгүйгээр цуцалдаг. Төлбөр тулгалт (`/api/cron/reconcile-
 * payments`, мөн 5 минут тутам) цуцлалтаас ӨМНӨ дор хаяж нэг удаа ажилласан
 * байхыг баталгаажуулах зөрүү — эс тэгвээс алдагдсан callback-тай төлбөр
 * хэзээ ч олдохгүйгээр цуцлагдана.
 *
 * Хэрэглэгчид энэ тоог төлбөрийн хуудас, захиалгын имэйл хоёр хэлнэ.
 */
export const RESERVE_TIMEOUT_MINUTES = 35;

/**
 * Төлбөрийн хуудсан дээр хэрэглэгчид хэлэх хугацаа (клиент, 2026-10). Бодит
 * цуцлалт нь `RESERVE_TIMEOUT_MINUTES` — дээрх 5 минутын зөрүү нь тулгалтын
 * дотоод нөөц тул хэрэглэгчид дугуй 30 гэж хэлнэ.
 */
export const PAYMENT_WINDOW_MINUTES = 30;

/** «Дараа авахаар хадгалах» — хэрэглэгч бүрийн дээд тоо (0116). Хуучнаас нь хасна. */
export const SAVED_CHECKOUTS_MAX = 10;

/**
 * Хэрэглэгчийн хүсэлтээр цуцалсан, төлсөн захиалгын буцаалтаас хасагдах
 * банкны шимтгэл, % — НИЙТ дүнгээс (хүргэлт орсон; цуцлах хугацаа нь
 * хүргэлтэд гарахаас өмнө тул хүргэлтийн төлбөр ч буцаагдана). Клиент,
 * 2026-09-30. Дүнг `refundBreakdown()` (src/lib/refund.ts) бодно.
 */
export const REFUND_FEE_PCT = 1;

/**
 * QPay-ийн шимтгэл, % — QPay-ээр төлөх захиалгын НИЙТ дүнгээс (хүргэлт
 * орсон). Ашгийн тайлан зардал болгон хасна (0111_report_finance). Клиент,
 * 2026-10-01.
 */
export const QPAY_FEE_PCT = 1;

/**
 * Санхүүгийн тайлан v2 (0218, туг `finance_report`) — цалин = Орлогын энэ %
 * (+ гараар оруулсан туслах ажилтны цалин). Клиент «Тайлан 11.11», слайд 5.
 */
export const FINANCE_SALARY_PCT = 12;

/**
 * Захиалга бүрийн courier-т төлөх хүргэлтийн зардал, ₮ — `orders.delivery_cost`
 * хоосон үед. Орон нутгийн дайвар г.м. ялгаатай бол админ захиалга дээр
 * засна (клиентийн шийдвэр 2026-12-13).
 */
export const FINANCE_DELIVERY_COST_DEFAULT = 8000;

/**
 * Доод хязгаар (ml) — шинэ бараа энэ утгаас эхэлнэ.
 *
 * Боломжит үлдэгдэл нь энэ тооноос доош ороход бараа «Бага» болж, хяналтын
 * самбарт сэрэмжлүүлэг гарна. 20ml байсныг 50 болгов: 20ml гэдэг нь ганцхан
 * 20ml decant-ын хэмжээ, өөрөөр хэлбэл сэрэмжлүүлэг нь сүүлчийн захиалга
 * гарсны дараа асдаг байсан — гааль, тээврийн хугацааг бодоход дахин
 * захиалахад хэтэрхий орой. Админ бараа тус бүрээр нь өөрчилж болно.
 */
export const DEFAULT_LOW_STOCK_ML = 50;

/**
 * Бэлгийн 1мл дээж (questions.md №2–3): one pick per full 200,000₮ of goods
 * value — coupon discount subtracted, shipping excluded. 200k → 1 pick,
 * 400k → 2 picks, and so on. Дээж нь зөвхөн админы бэлгийн сангаас гарна
 * (backlog A2); сан нь сар бүр солигддог гэсэн үүрэг байхгүй.
 */
export const GIFT_THRESHOLD = 200_000;
export const GIFT_SAMPLE_ML = 1;

/**
 * Эрхийн дээд хязгаар. Босго нь шугаман тул 5М₮-ийн захиалга 25 ширхэг 1мл
 * шаардах байсан — сан тэр болгоныг даахгүй, савлах ажил ч боломжгүй. 8 нь
 * 1.6М₮ дээр дүүрнэ; түүнээс дээш дүн эрх нэмэхгүй (2026-09-29: 5 → 8).
 * 4 устай сан × `GIFT_PER_PRODUCT_LIMIT` (2) = 8 тул хамгийн бага сан ч
 * бүтэн эрхийг даана.
 */
export const GIFT_MAX_SAMPLES = 8;

/**
 * Нэг уснаас хамгийн ихдээ хэдэн 1мл дээж. Сан цөөн устай үед (4 ус / 5 эрх)
 * давхардал зөвшөөрөхгүй бол хэрэглэгчийн эрх чимээгүй үрэгддэг; хязгааргүй
 * зөвшөөрвөл нэг ус хурдан дуусаж бэлгийн олон янз байдал алдагдана.
 */
export const GIFT_PER_PRODUCT_LIMIT = 2;

export const GENDERS = ["male", "female", "unisex"] as const;
export type Gender = (typeof GENDERS)[number];

/**
 * Үнэртний төрөл нь 0085-аас хойш админы удирддаг `concentrations` хүснэгт —
 * шинэ ус ирэхэд админ өөрөө бүртгэдэг тул хаалттай жагсаалт байхаа больсон.
 * Доорх нь зөвхөн seed/demo-гийн өгөгдмөл ба шинэ барааны анхдагч сонголт.
 */
export const DEFAULT_CONCENTRATIONS = [
  { code: "Extrait", label: "Extrait de Parfum" },
  { code: "Parfum", label: "Parfum" },
  { code: "Elixir", label: "Elixir" },
  { code: "EDP", label: "Eau de Parfum" },
  { code: "EDT", label: "Eau de Toilette" },
  { code: "EDC", label: "Eau de Cologne" },
  { code: "Eau Fraiche", label: "Eau Fraîche" },
  { code: "Perfume Oil", label: "Үнэрийн тос" },
  { code: "Attar", label: "Attar" },
  { code: "Body Mist", label: "Body Mist" },
  { code: "Hair Mist", label: "Hair Mist" },
] as const;

/** Шинэ барааны форм хоосон эхлэхгүйн тулд. */
export const DEFAULT_CONCENTRATION = "EDP";

/** Товчлолын урт — админ формын input болон Zod хоёр нэг хязгаартай. */
export const CONCENTRATION_CODE_MAX = 40;
export const CONCENTRATION_LABEL_MAX = 80;

export const GENDER_LABEL: Record<Gender, string> = {
  male: "Эрэгтэй",
  female: "Эмэгтэй",
  unisex: "Unisex",
};

/**
 * Шинэ бараа нэмэхэд галерейд сонгож нэмдэг савны зураг. Эх хувь нь
 * Storage-ийн `bottles/<style>.webp` (scripts/upload-bottle-images.ts),
 * формын урьдчилан харах зураг нь `public/bottles/`.
 */
export const BOTTLE_STYLES = ["black", "pink", "silver"] as const;
export type BottleStyle = (typeof BOTTLE_STYLES)[number];

/**
 * Админ бараа/багцад онооход сонгож болох савны өнгө. Мөнгөлөг сав нь зөвхөн
 * нэмэлт бараагаар (extras) зарагдана — үнэртэн цутгахад unisex ч хар саванд
 * орно (0219). `BOTTLE_STYLES` нь хуучин өгөгдөл, extras-д мөнгөлөгийг агуулсаар.
 */
export const ASSIGNABLE_BOTTLE_STYLES = ["black", "pink"] as const;
export type AssignableBottleStyle = (typeof ASSIGNABLE_BOTTLE_STYLES)[number];

export function isAssignableBottleStyle(
  s: string | null | undefined,
): s is AssignableBottleStyle {
  return (ASSIGNABLE_BOTTLE_STYLES as readonly string[]).includes(s ?? "");
}

export const BOTTLE_STYLE_LABEL: Record<BottleStyle, string> = {
  black: "Хар сав",
  pink: "Ягаан сав",
  silver: "Мөнгөлөг сав",
};

/**
 * Галерей дахь савны зургийн хуулбарын нэр (`addBottleImage`). Дэлгүүр түүнийг
 * тайрахгүй, бүтнээр нь харуулахад ашиглана.
 */
export const BOTTLE_IMAGE_URL_RE = /\/bottle-[0-9a-f-]{36}\.webp$/;

export const BOTTLE_STYLE_PREVIEW: Record<BottleStyle, string> = {
  black: "/bottles/black-bottle.png",
  pink: "/bottles/pink-bottles.jpg",
  silver: "/bottles/silver-bottle.png",
};

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipping",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Хүлээгдэж буй",
  confirmed: "Баталгаажсан",
  shipping: "Хүргэгдэж буй",
  delivered: "Хүргэгдсэн",
  cancelled: "Цуцлагдсан",
};

/**
 * Төлвийн чипний өнгө. Дөрвөн файлд ижилхэн бичигдсэн байсан (хэрэглэгчийн
 * захиалгын жагсаалт, дэлгэрэнгүй, /order/[token]) — админы хэсэгт бол огт
 * өнгөгүй (жагсаалт) эсвэл гурван утгад л буурсан (дэлгэрэнгүй, confirmed/
 * shipping/delivered бүгд ижил ногоон) байв. Нэг эх сурвалж болгов.
 */
export const ORDER_STATUS_STYLE: Record<OrderStatus, string> = {
  pending: "bg-amber-500/15 text-amber-500",
  confirmed: "bg-sky-500/15 text-sky-500",
  shipping: "bg-violet-500/15 text-violet-400",
  delivered: "bg-emerald-500/15 text-emerald-500",
  cancelled: "bg-red-500/20 text-red-400",
};

/**
 * Бэлдсэн эсэхийг (orders.prepared_at, 0099) солиж болох төлвүүд. Хүлээгдэж
 * буй нь төлөгдөөгүй, хүргэгдсэн/цуцлагдсан нь хаагдсан.
 */
export const PREPARABLE_ORDER_STATUSES = [
  "confirmed",
  "shipping",
] as const satisfies readonly OrderStatus[];

/**
 * Хүргэлтийн шошго хэвлэж болох төлөв (0202, `label_print`). `shipping` нь
 * 11:00-ийн `auto_dispatch_orders`-ийн дараа хоцорч хэвлэх боломж (2026-12).
 */
export const LABEL_PRINTABLE_ORDER_STATUSES = [
  "confirmed",
  "shipping",
] as const satisfies readonly OrderStatus[];

/** Нэг удаад хэвлэх шошгоны дээд тоо — жагсаалтын нэг хуудас (50). */
export const LABEL_PRINT_MAX = 50;

/** `/admin/orders?status=` дээрх төлөв биш шүүлт: баталгаажсан + бэлдээгүй. */
export const UNPREPARED_FILTER = "unprepared";

export const PAYMENT_STATUSES = ["unpaid", "paid", "refunded"] as const;
export type PaymentStatusValue = (typeof PAYMENT_STATUSES)[number];

/**
 * Төлбөрийн төлвийн шошго. Захиалгын төлөв нь `ORDER_STATUS_LABEL`-аар нэг
 * эх сурвалжтай байхад төлбөрийн төлөв нь дөрвөн файлд гараар хуулсан ижил
 * ternary байсан — админы хүснэгт, админы дэлгэрэнгүй, төлвийн хяналт,
 * хэрэглэгчийн дэлгэрэнгүй. Тохиолдлоор л таарч байсан тул энд төвлөрүүлэв.
 */
export const PAYMENT_STATUS_LABEL: Record<PaymentStatusValue, string> = {
  unpaid: "Төлөөгүй",
  paid: "Төлсөн",
  refunded: "Буцаагдсан",
};

/**
 * Shipping zones (seed/fallback only — the storefront reads settings.shipping
 * so the admin's A10 configuration is what customers actually pay).
 *
 * The live table is хороо-level: the client's sheet prices all 204 хороо one by
 * one (docs/delivery/delivery-zones-ub-template.csv, built into
 * settings.shipping by scripts/build-shipping-settings.ts). Restating that here
 * would be 204 keys nobody reads and a second copy to keep in step, so this
 * seed stays at district granularity — a sane default for an environment that
 * has no settings row yet, never a substitute for the imported table.
 *
 * `deliverable: false` marks a zone we cannot serve at all (requirement_fb.md:
 * "бүс сонговол хүргэлт хийх боломжгүй байдлаар"). It starts empty: which
 * хороо are refused is a client decision that arrives with the sheet.
 * `remote: true` marks countryside zones, where the customer is reminded to
 * name the bus/transport pickup point.
 */
export const SHIPPING_ZONES: readonly ShippingZoneConfig[] = [
  {
    code: "A",
    name: "А бүс (хотын төв)",
    fee: 7000,
    deliverable: true,
    remote: false,
    // Баянгол, Сүхбаатар, Чингэлтэй, Хан-Уул
    areas: ["MN1107", "MN1119", "MN1125", "MN1122"],
  },
  {
    code: "B",
    name: "Б бүс (алслагдсан хороолол)",
    fee: 9000,
    deliverable: true,
    remote: false,
    // Баянзүрх, Сонгинохайрхан
    areas: ["MN1110", "MN1116"],
  },
  {
    code: "C",
    name: "В бүс (захын хороолол)",
    fee: 10000,
    deliverable: true,
    remote: false,
    // Хороо түвшний бүс: админ Тохиргоо хуудсаар тодорхой хороодыг Б-ээс
    // энд өргөнө.
  },
  {
    code: "R",
    name: "Орон нутаг",
    fee: 9000,
    deliverable: true,
    remote: true,
    // Налайх, Багануур, Багахангай — хотын дүүрэг ч илгээмж унаагаар явдаг тул
    // орон нутгийн үнээр бодогдоно (клиентийн 2026-09 залруулга). Бусад аймаг
    // энд бичигдэхгүй: Улаанбаатараас гадуурх хаяг checkout дээр өөрөө энэ
    // бүсэд унана (features/checkout/api.ts ruralFallback).
    areas: ["MN1113", "MN1101", "MN1104"],
  },
  {
    code: "X",
    name: "Хүргэлт хийхгүй",
    fee: 0,
    deliverable: false,
    remote: false,
    areas: [],
  },
];

export interface ShippingZoneConfig {
  /**
   * Stable identifier (A/B/C/R/X) — what gets stored on `orders.ship_zone` and
   * matched against, so the admin can rename or re-price a zone without
   * breaking historical orders or the checkout lookup. `name` is display only.
   */
  code: string;
  name: string;
  fee: number;
  /** false = we do not deliver here; checkout blocks the order. */
  deliverable: boolean;
  /** true = countryside; remind the customer to pick a transport point. */
  remote: boolean;
  /**
   * adm2 p-codes (optionally `code:khoroo`) covered by this zone — the admin
   * fills these in on the Тохиргоо page and checkout then picks the zone from
   * the address (todo.md B5b). Absent = manual selection only.
   */
  areas?: string[];
}

export const PAYMENT_METHODS = [
  { value: "qpay", label: "QPay (QR код)" },
  { value: "bank_transfer", label: "Банк шилжүүлэг" },
] as const;

/**
 * Seeded scent families. The live list lives in the `scent_families` table and
 * the admin adds/removes rows there (Тохиргоо → Үнэрийн төрөл); these are the
 * rows 0018_scent_families.sql inserts, reused as the demo-mode catalogue and
 * as a label fallback when a product references a family that was deleted.
 */
export const DEFAULT_SCENT_FAMILIES = [
  { slug: "floral", label: "Цэцэгт", iconUrl: "/family-floral.png" },
  { slug: "woody", label: "Модлог", iconUrl: "/family-woody.png" },
  { slug: "fresh", label: "Сэргэг", iconUrl: "/family-fresh.png" },
  { slug: "oriental", label: "Дорнын", iconUrl: "/family-oriental.png" },
  { slug: "citrus", label: "Цитрус", iconUrl: "/family-citrus.png" },
  { slug: "spicy", label: "Халуун", iconUrl: "/family-spicy.png" },
] as const;

export const SEASONS = ["spring", "summer", "autumn", "winter", "all"] as const;
export type Season = (typeof SEASONS)[number];

export const SEASON_LABEL: Record<Season, string> = {
  spring: "Хавар",
  summer: "Зун",
  autumn: "Намар",
  winter: "Өвөл",
  all: "Бүх улирал",
};

/**
 * Үнэрийн мөр / sillage (0078) — quiz-ийн эрчмийн тэнхлэг бөгөөд барааны
 * хуудсанд «Үнэрийн мөр» гэж харагдана. Админ Бага/Дунд/Их-ээс сонгоно.
 */
export const SILLAGES = ["light", "medium", "strong"] as const;
export type Sillage = (typeof SILLAGES)[number];

export const SILLAGE_LABEL: Record<Sillage, string> = {
  light: "Бага",
  medium: "Дунд",
  strong: "Их",
};

export const ROLES = [
  "guest",
  "customer",
  "courier",
  "operator",
  "super_admin",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  guest: "Зочин",
  customer: "Хэрэглэгч",
  courier: "Хүргэгч",
  operator: "Оператор",
  super_admin: "Супер админ",
};

/** Ажилтны эрхүүд — эрх солих / хориглохыг зөвхөн super_admin хийнэ. */
export const STAFF_ROLES: readonly Role[] = [
  "courier",
  "operator",
  "super_admin",
];

/** Админы хэрэглэгчийн хуудас: V point-ийн түүхийн дээд мөр (бүлэглэхээс өмнө). */
export const CUSTOMER_LEDGER_LIMIT = 60;
/** Сүүлийн төлсөн захиалгаас хойш ийм олон хоног өнгөрвөл «идэвхгүй». */
export const CUSTOMER_DORMANT_DAYS = 90;
/** «Цааш үзэх» дарахад V point түүхийн дээд мөр. */
export const CUSTOMER_LEDGER_LIMIT_ALL = 1000;
/** Хэрэглэгчийн хуудасны захиалгын хүснэгтийн нэг хуудас. */
export const CUSTOMER_ORDERS_PER_PAGE = 20;
/** Админ V point-ийг нэг удаад ±энэ хэмжээнээс илүүгээр засахгүй (андуурлаас). */
export const ADMIN_POINTS_ADJUST_MAX = 1_000_000;
/** V point засварын шалтгааны дээд урт — DB check `loyalty_ledger_note_len` (0242). */
export const ADMIN_POINTS_NOTE_MAX = 200;

/**
 * Гарах үед Supabase-ийн хариуг хэр удаан хүлээх вэ (мс).
 *
 * Сессийг сервер тал дээр хүчингүй болгох нь зөв — гэхдээ тэр дуудлага
 * саатсанаас болж хэрэглэгч гарч чадахгүй байх нь буруу. Хугацаа дуусвал
 * cookie-г ямар ч тохиолдолд устгаад цааш явна (`/api/auth/sign-out`).
 */
export const SIGN_OUT_TIMEOUT_MS = 2_500;

/**
 * Хайлт эхлэх хамгийн богино урт (backlog H1.3).
 *
 * Нэг үсгээр хайхад бараг бүх каталог таардаг — хэрэглэгчид ямар ч мэдээлэл
 * өгөхгүй, сервер рүү үсэг дарах бүрд дэмий хүсэлт явна. Мөн trigram индекс
 * 3 тэмдэгтээс богино хэвийн дээр ажиллахгүй тул хязгаар нь техникийн ч
 * утгатай.
 */
export const MIN_SEARCH_LENGTH = 2;

/** Хайлтын талбаруудын (header, глобал панель, каталог) нэгдсэн placeholder. */
export const SEARCH_PLACEHOLDER = "Нэр, брэнд хайх";

/** Багц үүсгэгчид зөвхөн ус сонгогдоно — багц дотор багц орохгүй. */
export const BUILDER_SEARCH_PLACEHOLDER = "Үнэртэн, брэнд хайх";

/** Глобал хайлтын нэг төрөлд (багц, брэнд) ногдох илэрцийн тоо. */
export const SEARCH_LIMIT_PER_KIND = 5;

/**
 * Глобал хайлтын барааны илэрцийн тоо — бусад төрлөөс их: брэндийн нэрээр
 * хайхад (жишээ нь «dior») тухайн брэндийн бүх ус харагдах ёстой. Хамгийн олон
 * бараатай брэнд 9 (YSL, 2026-11) — нөөцтэй.
 */
export const SEARCH_PRODUCT_LIMIT = 12;

/**
 * Бүтээгдэхүүний хуудсанд нэг удаад харуулах сэтгэгдлийн тоо.
 *
 * Эхний багц нь сервер талд рендерлэгдэж (SEO, ISR-д кэшлэгдэнэ), үлдсэнийг нь
 * «Цааш үзэх» товч клиентээс татна — өмнө нь бүх сэтгэгдлийг хязгааргүй татаж
 * байсан. Хоёр баганат grid-д жигд дүүрэхээр 6.
 */
export const REVIEWS_PAGE_SIZE = 6;

/**
 * Сэтгэгдлийн текстийн дээд урт.
 *
 * Зориуд богино: сэтгэгдэл нь бүтээгдэхүүний хуудсанд нэг харцаар уншигдах
 * богино сэтгэгдэл байх ёстой, эссэ биш. Zod (client + server) ба DB check
 * гурвуулаа энэ утгыг барина (0072).
 */
export const REVIEW_BODY_MAX = 200;

/**
 * Хяналттай сэтгэгдэл (0162, feature flag `review_moderation`): зайг
 * тооцохгүйгээр доод тал нь хэдэн тэмдэгт. DB trigger
 * (`reviews_moderation_guard`) ижил тоог барина.
 */
export const REVIEW_MODERATED_BODY_MIN = 50;
/** Хяналттай сэтгэгдлийн дээд урт — DB check `reviews_body_len` (0162). */
export const REVIEW_MODERATED_BODY_MAX = 1000;

/** Нүүрэнд харуулах сонгосон сэтгэгдлийн дээд тоо (шинэ нь эхэнд, 3 баганаар). */
export const HOME_FEATURED_REVIEWS_MAX = 6;

export type ReviewStatus = "pending" | "approved" | "rejected";

/** Хэрэглэгчид харагдах төлөв («Миний захиалга»). */
export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  pending: "Шалгагдаж байна",
  approved: "Оноо цуглуулсан",
  rejected: "Цуцлагдсан",
};

/** Админ цуцлахдаа сонгох шалтгаан — DB check `reviews_reject_reason_check`. */
export const REVIEW_REJECT_REASONS = [
  "profanity",
  "false_info",
  "other",
] as const;
export type ReviewRejectReason = (typeof REVIEW_REJECT_REASONS)[number];

/** «Бусад» шалтгааны тайлбарын дээд урт — DB check `reviews_reject_note_len`. */
export const REVIEW_REJECT_NOTE_MAX = 300;

export const REVIEW_REJECT_REASON_LABEL: Record<ReviewRejectReason, string> = {
  profanity: "Ёс бус үг хэллэг ашигласан",
  false_info: "Илт худал мэдээлэл оруулсан",
  other: "Бусад",
};

/**
 * Дундаж захиалгын дүн (AOV) — зөвхөн **тооцооны таамаг**, дүрэм биш.
 *
 * Азын хүрдний эдийн засаг (docs/lucky-wheel.md §3) бүхэлдээ үүн дээр
 * тулгуурладаг: хувиар хөнгөлөх купоны бодит үнэ нь сагснаас хамаарна.
 * 2026-09-07-оос хойш хүрдний хувийн купонд дээд хязгаар байхгүй болсон тул
 * админ дээрх «дундаж шагнал / эргэлт» тооцоо үүнгүйгээр 5% ба 10% купоныг
 * 0₮ гэж үнэлж, тоог дуугүйхэн дорд харуулах байсан.
 */
export const ASSUMED_AOV = 80_000;

/**
 * Банкны шилжүүлгийн данс — «bank_transfer» захиалгын төлбөрийн хуудсанд.
 *
 * Хуудсанд шигтгэсэн байснаас энд гарсан: төлбөрийн заавар нь агуулга биш,
 * тохиргоо. Утгууд нь клиентээс бодит данс ирэх хүртэлх түр зуурын байршуулагч
 * бөгөөд солиход зөвхөн энэ мөрүүд өөрчлөгдөнө.
 *
 * ⚠️ **Доорх данс нь ЖИШИГ, бодит биш.** Одоогоор худалдан авагчид хүрдэггүй:
 * checkout нь `paymentMethod: "qpay"`-г хатуу дамжуулдаг тул шилжүүлгийн
 * захиалга үүсэх зам байхгүй (клиентийн шийдвэр, 2026-09-13). Шилжүүлгийг
 * нээхийн ӨМНӨ энэ гурван утгыг бодит данс болгоно — эс бөгөөс мөнгө байхгүй
 * данс руу явна.
 */
export const BANK_TRANSFER = {
  bank: "Хаан банк",
  account: "5000 1234 5678",
  holder: "Вонсэнт ХХК",
} as const;

/**
 * Барааны хуудасны «Төстэй бараа» хэсгийн DOM id.
 *
 * Хоёр компонент хуваалцдаг: хуудас өөрөө үүнийг зүүж, `ProductPurchase`-ийн
 * мобайл наалдсан зурвас үүнийг ажигладаг — тэр хэсэг дэлгэцэд ороход зурвас
 * өөрөө арилдаг (өөр барааны карт дээр энэ барааны «Захиалах» суух нь замд ч
 * саад, утга нь ч буруу). Тиймээс мөрөнд бичсэн шидэт утга биш, нэг эх сурвалж.
 */
export const RELATED_SECTION_ID = "related-products";

/**
 * API-д хүсэлтийн хязгаар (backlog §2.1) — бодлого бүр «цонх тутам хэдэн
 * хүсэлт» гэж уншигдана. Хэрэгжилт нь GCRA (0076_rate_limits.sql): цонхны
 * дотор `limit` хүсэлтийг цуваагаар нь зөвшөөрч, дараа нь `windowSec / limit`
 * тутамд нэгийг дусаана.
 *
 * Утгууд нь **энгийн хэрэглэгчийн хамгийн идэвхтэй үеэс** дээгүүр байхаар
 * сонгогдсон: Монголд гар утасны операторууд NAT ард олон захиалагчийг нэг
 * IP-ээр гаргадаг тул нэвтрээгүй цэгүүд (quiz, coupon) өгөөмөр байх ёстой.
 * Хатуулах шаардлагатай бол Sentry дээрх 429-ийн тоог эхлээд хар.
 */
export const RATE_LIMITS = {
  /** Холбоо барих форм — нэг хүн өдөрт хэд ч бичихгүй. */
  contact: { limit: 3, windowSec: 10 * 60 },
  /** Имэйл бүртгэл/цуцлалт — данстай хэрэглэгч, спам утга учиргүй. */
  newsletter: { limit: 5, windowSec: 60 * 60 },
  /** Купон шалгах — код таах оролдлогыг сааруулна (checkout-д debounce бий). */
  coupon: { limit: 20, windowSec: 60 },
  /** Сэтгэгдэл — нэг хэрэглэгч бараа тутамд нэгийг л үлдээдэг. */
  review: { limit: 10, windowSec: 60 * 60 },
  /** Захиалга — reserve/RPC хамгийн үнэтэй зам, гэхдээ дахин оролдлого элбэг. */
  order: { limit: 10, windowSec: 10 * 60 },
  /** Quiz — нэвтрэхгүйгээр ажилладаг, каталогийн хайлт хийдэг тул хямд биш. */
  quiz: { limit: 30, windowSec: 5 * 60 },
  /**
   * Зураг байршуулалт — sharp боловсруулалт CPU/Storage-д хамгийн үнэтэй.
   * Зөвхөн үйлчлүүлэгчийн хавтас (avatar): ажилтны хавтас role шалгалтаар
   * хаалттай бөгөөд бараа олноор оруулах урсгалыг зогсоох ёсгүй.
   */
  upload: { limit: 30, windowSec: 10 * 60 },
  /**
   * verify.mn MO-SMS сесс нээх — нэг дугаарт. Гадны үйлчилгээ рүү залгадаг
   * цорын ганц нээлттэй цэг тул хоёр тэнхлэгээр хэмжинэ. Сесс ~5 минут амьдардаг
   * бөгөөд хэрэглэгч SMS-ээ өөрөө илгээдэг: 10 минутад 3 удаа эхлүүлэх нь
   * «код ирсэнгүй, дахин эхлүүлье» гэсэн жинхэнэ урсгалд хангалттай.
   */
  verifyStartPhone: { limit: 3, windowSec: 10 * 60 },
  /** Мөн IP-ээр: дугаар солиод л дахин эхлүүлэхээс сэргийлнэ. */
  verifyStartIp: { limit: 10, windowSec: 10 * 60 },
  /**
   * Нэвтрэх: IP-ээс ирсэн *буруу* нууц кодын тоо (`peekRateLimit` +
   * бүтэлгүйтэлд `checkRateLimit`). Дугаарын түгжээ (5 буруу → 15 мин)
   * нь олон дугаар дээр «1234»-ийг туршихыг зогсоодоггүй — 4 оронтой код
   * тул энэ нь гол хамгаалалт. Амжилттай нэвтрэлт тоологдохгүй тул операторын
   * NAT ард олон хэрэглэгч нэг IP хуваалцсан ч хаагдахгүй.
   */
  loginFailIp: { limit: 20, windowSec: 60 * 60 },
  /**
   * Захиалга хайх (`/order/find`). `order_no` нь дараалсан sequence тул энэ
   * цэг нь хамгийн тод тандалтын гадаргуу: хязгаар нь утас таах оролдлогыг
   * утгагүй болгох ёстой. Жинхэнэ хэрэглэгч 1-2 удаа л бичнэ.
   */
  orderLookup: { limit: 10, windowSec: 10 * 60 },
  /**
   * Төлбөрийн төлөв асуух (`/api/payments/status`). Хуудас өөрөө 3 секунд
   * тутам асуудаг тул өгөөмөр байх ёстой — гэхдээ `verify=1` нь QPay руу
   * гадагш дуудлага хийдэг учир хязгааргүй байж болохгүй.
   */
  paymentStatus: { limit: 120, windowSec: 5 * 60 },
  /**
   * QPay-ийн callback. Нэг захиалгад QPay нэг л ping илгээдэг бөгөөд
   * алдаа гарвал дахин оролддог — хэдхэн дуудлага. Хязгаар нь нууц алдагдсан
   * үеийн хоёр дахь давхарга: дуудалт бүр QPay руу гадагш `payment/check`
   * илгээдэг тул хязгааргүй байх ёсгүй.
   */
  qpayWebhook: { limit: 60, windowSec: 5 * 60 },
  /**
   * Шинэ үнэртний санал (0137) — нэвтэрсэн хэрэглэгч, давхар санал тоологдохгүй
   * тул зөвхөн спамын хамгаалалт: жинхэнэ хэрэглэгч өдөрт хэдхэнийг л бичнэ.
   */
  perfumeRequest: { limit: 10, windowSec: 24 * 60 * 60 },
  /**
   * Мэдэгдэл илгээх / хуваарьлах (0138) — staff, гэхдээ нэг товч бүх
   * хэрэглэгч рүү очдог тул андуурч олон дарахаас хамгаална.
   */
  broadcastSend: { limit: 10, windowSec: 60 * 60 },
  /** «Надад туршиж илгээх» — зөвхөн өөртөө, засах явцад хэд хэдэн удаа. */
  broadcastTest: { limit: 30, windowSec: 10 * 60 },
  /**
   * Бэлгийн код оруулах (0179) — хэрэглэгчээр. Код 32^8 хувилбартай, гэхдээ
   * таах оролдлогыг утгагүй болгох нь энэ хязгаар: жинхэнэ хүн 1–2 удаа.
   */
  giftCardRedeem: { limit: 5, windowSec: 10 * 60 },
  /** Мөн IP-ээр — олон бүртгэлээр ээлжлэн таахаас. */
  giftCardRedeemIp: { limit: 20, windowSec: 60 * 60 },
  /** Бэлгийн картыг имэйлээр (дахин) илгээх — хүний хаяг руу спам болохоос. */
  giftCardSend: { limit: 5, windowSec: 60 * 60 },
  /**
   * WeSend OTP илгээх (0205, туг `sms_otp`) — SMS бүрийг БИД төлдөг (80₮,
   * баярын өдөр ×2) тул verify.mn-ийнхээс хатуу. Нэг дугаарт: 60с cooldown
   * (SMS_OTP.resendCooldownSec) дээр нэмээд 10 минутад 3.
   */
  otpSendPhone: { limit: 3, windowSec: 10 * 60 },
  /**
   * Мөн IP-ээр — олон дугаар руу ээлжлэн илгээх (SMS pumping)-ээс. Операторын
   * NAT ард олон хэрэглэгч нэг IP-тэй тул 5 хэт хатуу байв (dev туршилт);
   * зардлыг дугаарын хязгаар + otpSendGlobal хамгаална.
   */
  otpSendIp: { limit: 10, windowSec: 10 * 60 },
  /**
   * Бүх хэрэглэгчийн нийлбэр, өдөрт — довтолгооны үед зардлыг таслах дээд
   * хязгаар. Давбал хэрэглэгч verify.mn (өөрөө SMS илгээх) руу шилжинэ.
   */
  otpSendGlobal: { limit: 500, windowSec: 24 * 60 * 60 },
  /** Код шалгах — WeSend өөрөө кодонд 5 буруу зөвшөөрдөг; энэ нь IP-ийн давхарга. */
  otpCheck: { limit: 20, windowSec: 10 * 60 },
  /** WeSend webhook — эвент ховор; нууц алдагдсан үеийн хоёр дахь давхарга. */
  wesendWebhook: { limit: 60, windowSec: 5 * 60 },
  /**
   * Маркетинг SMS-ийн унтраалт (туг `sms_marketing`) — дарах бүрт WeSend-ийн
   * API дуудагдана; project-ийн 20/с хязгаарыг нэг хүн шавхахгүй.
   */
  smsMarketingToggle: { limit: 10, windowSec: 10 * 60 },
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;

/**
 * Танилцуулга (`/about`) ба Блог (`/blog`) хуудсууд түр нуугдсан эсэх
 * (клиентийн шийдвэр, 2026-09-13).
 *
 * Цэс, footer, sitemap, хайлтын үр дүнгээс холбоосуудыг нь аль хэдийн хассан;
 * энэ тугийг route бүр шалгаж, шууд URL-ээр орох замыг 404 болгоно. Хуудсуудыг
 * эргүүлж нээхэд үүнийг `false` болгоод холбоосуудыг нь буцааж тавина.
 *
 * Төрлийг зориуд `boolean` гэж бичив: literal `true` бол TypeScript доорх
 * кодыг хүрэшгүй гэж үзээд narrowing-оо алддаг.
 */
export const CONTENT_PAGES_HIDDEN: boolean = true;

export interface FeatureFlagMeta {
  /** Админы «Feature flag» хуудсанд харагдах нэр. */
  label: string;
  /** Асаахад юу нээгдэх вэ — UI, API, trigger/cron. */
  description: string;
  /** Болиулсан feature — хаалттай үед админы хураагдсан бүлэгт орно. */
  retired?: boolean;
}

/** Туг ийм хоног асаалттай байвал тогтворжсон гэж үзэж админд хураана. */
export const FEATURE_FLAG_SETTLED_DAYS = 14;

/**
 * Feature flag-ийн жагсаалт (0133, CLAUDE.md «Шинэ feature → prod»).
 *
 * Шинэ feature бүр энд түлхүүрээ ТӨГСГӨЛД нь нэмж (админд урвуу дарааллаар —
 * шинэ нь хамгийн дээр харагдана), өөрийн migration-д
 * `insert into feature_flags (key) values ('<key>') on conflict do nothing;`
 * хийнэ. Утга нь САНД (dev/prod тус тусдаа) — энд зөвхөн нэр. Feature нээгдэж
 * тогтворжсоны дараа тугийг кодоос ба сангаас хамт устгана.
 *
 * Жишээ:
 *   tier_list: {
 *     label: "Tier list",
 *     description: "Хэрэглэгчийн зэрэглэл: /account цэс, API, оноо олгох trigger.",
 *   },
 */
export const FEATURE_FLAGS = {
  lucky_wheel: {
    label: "Азын хүрд",
    description:
      "/lucky-wheel хуудас, цэс ба купоны холбоосууд, /api/lucky-wheel, төлөгдсөн захиалгаас эрх олгох trigger (0134); гранд шагнал (2мл багц) сонгох /api/lucky-wheel/prizes, checkout-д хавсаргах place_order_with_prize, сануулгын cron (0165); бодит бараа шагнал, админаас шагнал нэмэх/хасах, хүрдний тайлан (0170). Эргүүлэх ажиллагаа нь Азын хүрдний «Идэвхтэй» тохиргоогоор тусдаа.",
  },
  campaigns: {
    label: "Кампанит ажил",
    description:
      "Админ → Маркетинг → Кампанит ажил (/admin/campaigns, /api/admin/campaigns), бүртгүүлэхэд купон олгох RPC (0135), шинэ хэрэглэгчийн мэндчилгээний цонх (/api/campaigns/welcome). Купон олголт нь кампанит ажил бүрийн «Идэвхтэй» тохиргоогоор тусдаа.",
  },
  perfume_requests: {
    label: "Үнэртний санал",
    description:
      "Хэрэглэгч шинэ үнэртэн санал болгох: /request, хайлт хоосон үеийн ба footer/цэсний холбоосууд, /api/perfume-requests, админ /admin/requests (/api/admin/perfume-requests), submit/merge RPC (0137).",
  },
  notifications: {
    label: "Мэдэгдэл",
    description:
      "Header-ийн хонх, toast, /account/notifications, /api/notifications, админ /admin/broadcasts (/api/admin/broadcasts), notify_user/send_broadcast RPC ба хуваарьт илгээлтийн cron (0138), оноо/үнэгүй эрх/захиалгын мэдэгдэл (0139–0141).",
  },
  user_tiers: {
    label: "Хэрэглэгчийн түвшин",
    description:
      "Standard/Gold/Platinum/Sapphire/Ruby: /account/tier хуудас, профайл ба цэсний түвшний хүрээ, сэтгэгдлийн зургийн хүрээ, нүүр хуудасны «Top 3 хэрэглэгч», «Миний захиалга»-ын нийт дүн, /api/account/tier, mark_order_paid-ийн түвшний V point хувь (0143). Унтраалттай үед оноо хуучин settings.loyalty дүрмээр бодогдоно.",
  },
  extras_shop: {
    label: "Нэмэлт бараа",
    description:
      "Бэлгийн хайрцаг, грамын сав, үлдэгдэлтэй шил, шприц г.м.: каталогийн «Нэмэлт бараа» таб, /extras/*, хайлт, сагс ба checkout, place_order-ийн нэмэлт барааны салаа, үлдэгдэлтэй шилний түгжээ (0145–). Админ → Каталог → Нэмэлт бараа (/admin/extras, /api/admin/extras) мөн тугаар хаагдана (plan §14).",
  },
  vial_inventory: {
    label: "Савны тоон нөөц",
    description:
      "Хоосон декант савыг ширхэгээр тоолох: /admin/bottles-ийн тоон горим, «Грамын сав» ангилал, хэмжээ зарагдах эсэх (variant_sellable) савны тоогоор, захиалгад савны reserve (0145–). Унтраалттай үед хуучин асаах/унтраах түгжээ (0095) хэвээр.",
  },
  review_moderation: {
    label: "Сэтгэгдлийн хяналт",
    description:
      "Сэтгэгдэл админ батласны дараа нийтлэгдэж, оноо батлах үед олгогдоно: 50+ тэмдэгт, худалдаж авсан ус, бүрэн бүртгэл, засах/устгах боломжгүй; «Миний захиалга»-ын төлөв, админ /admin/reviews (/api/admin/reviews), нүүрний сонгосон сэтгэгдэл, /api/reviews/eligibility, moderation guard trigger ба award_review_points (0162).",
  },
  profile_info: {
    label: "Миний мэдээлэл",
    description:
      "/account/info хуудас (зураг, нэр, утас, имэйл, хүйс, төрсөн өдөр, ажил, хаяг, дуртай үнэрийн төрөл/үнэртэн), профайлын «Миний мэдээлэл» мөр (асаалттай үед «Засах» товч нуугдана), /api/account/profile-info, бүрэн бөглөсөн үеийн нэг удаагийн V point — claim_profile_reward (0163). Хэмжээ нь Админ → V point → «Мэдээлэл бөглөсний урамшуулал».",
  },
  sale_page: {
    label: "Хямдрал",
    description:
      "Админ → Маркетинг → Хямдрал (/admin/sales, /api/admin/sales): олон бараанд нэг дор хэмжээ бүрийн хувиар хугацаатай хямдрал тавих/цуцлах ба барааны үнийн хүснэгтэд эхлэх/дуусах хугацаа (0166: apply_bulk_sale, clear_bulk_sale). Хугацаа дуусмагц үнэ өөрөө энгийн болно. Багц хамаарахгүй, хэрэглэгчийн талд шинэ хуудас байхгүй.",
  },
  named_sales: {
    label: "Нэртэй хямдрал",
    description:
      "Админ → Маркетинг → Хямдрал-ыг нэртэй хямдралуудын жагсаалт + шинэ/засах хуудас болгоно (/admin/sales/new, /admin/sales/[id], /api/admin/sales/named). Бараа нэг зэрэг зөвхөн нэг дуусаагүй хямдралд; хуучин нэргүй хямдрал «Нэргүй» бүлэг болж харагдана (0188: sales, product_variants.sale_id, save_sale/end_sale/delete_sale). «Хямдрал» (sale_page) тугтай хамт асаана. Хаалттай үед хуучин «Хямдрал» хуудас хэвээр, бичих RPC FEATURE_DISABLED.",
  },
  sale_events: {
    label: "Арга хэмжээ (хугацаат хямдрал)",
    description:
      "Black Friday, Цагаан сар г.м. нэртэй, хугацаатай хямдрал: Админ → Маркетинг → Арга хэмжээ (/admin/sale-events, /api/admin/sale-events), каталогийн «?event=» шүүлтүүр, chip, зурвас, тоолуур, барааны картын badge, /sale/[slug] богино хаяг, шөнийн /api/cron/midnight-revalidate (хил нь УБ 00:00). Үнэ variant_price()-д тооцоологдоно (0181) — sale_price-д бичигдэхгүй, гар хямдрал дарагдахгүй. Хаалттай үед үнэ, каталогт ямар ч нөлөөгүй, бичих RPC FEATURE_DISABLED.",
  },
  sale_event_bundles: {
    label: "Арга хэмжээнд бэлэн багц",
    description:
      "Арга хэмжээний студид (/admin/sale-events) бэлэн багц сонгож хэмжээ бүрт хувь бичих (task 16.7). Event-ийн хувь багцын суурь хувийг орлоно (greatest — хэзээ ч үнэтэй болохгүй), дуусахад өөрөө буцна (0190 live_event_collection_discounts). Каталогийн «?event=», chip, badge-д багц гарна; захиалгын задаргаанд «Багцын хямдрал» + «<Event нэр>» мөр. «Арга хэмжээ» (sale_events) тугтай хамт асаана. Хаалттай үед багцын үнэ, каталог, захиалга өмнөх шигээ, багцын бичилт FEATURE_DISABLED.",
  },
  hero_admin: {
    label: "Нүүрний баннер (админ)",
    description:
      "Нүүрний hero-гийн текст, товч, холбоос, зураг, хуваарийг админ бичнэ: Админ → Сайт → Нүүрний баннер (/admin/heroes, /api/admin/heroes), арга хэмжээтэй холбох, 390/768/1440 урьдчилж харах (/hero-preview), live_hero() (0182). Хаалттай үед нүүр кодын hero-г (HOME_CAMPAIGNS) харуулна, бичилт FEATURE_DISABLED.",
  },
  meta_capi: {
    label: "Meta Conversions API",
    description:
      "Төлбөр баталгаажих мөчид (QPay болон гараар баталсан) Purchase event-ийг серверээс Meta руу илгээнэ — browser pixel-ийн алдагдсан худалдан авалтыг нөхнө (lib/meta/capi.ts). Захиалга үүсэхэд _fbp/_fbc cookie, IP, user agent-ийг захиалга дээр хадгална (0171). Утас, имэйлийг SHA-256 hash хийж явуулна. META_CAPI_ACCESS_TOKEN env шаардлагатай.",
  },
  sale_display: {
    label: "Хямдралын харагдац (rail, тоолуур)",
    description:
      "Нүүрний «Хямдралтай» rail (Эрэлттэй-н дараа; зөвхөн хямдралтай дан бараа, дуусах хугацаа ойр → хувь их) ба барааны картын хямдрал дуусах тоолуур «7 өдөр 16:45:32» (task 2.1, 2.2). Тоолуур зөвхөн браузер дээр гүйнэ. Хаалттай үед нүүр, каталог өмнөх шигээ (rail, тоолуур байхгүй). Өгөгдөл хуримтлуулдаггүй.",
  },
  gift_cards: {
    label: "Бэлгийн карт",
    description:
      "100k/200k/300k/500k₮-ийн бэлгийн карт: /gift-cards (зочин харна, худалдан авахад нэвтрэлт), /gift/[token] хүлээн авагчийн хуудас, /account/gift-cards, кодыг V point болгох, имэйлээр илгээх; place_gift_card_order, mark_order_paid-ийн картын салаа, redeem_gift_card, хугацаа дуусгах cron (0179). Админ → Бэлгийн карт мөн тугаар хаагдана (gift-cards-plan). АНХААР: карт зарагдсаны дараа хаавал хүлээн авагч кодоо оруулж чадахгүй ч 1 жилийн хугацаа нь үргэлжлэн тоологдоно — нээгдсэний дараа хаахгүй байх.",
  },
  gift_samples: {
    label: "Бэлгийн үнэрүүд (1мл дээж)",
    retired: true,
    description:
      "Захиалгын 200,000₮ тутамд 1мл бэлгийн дээж: Админ → Маркетинг → Бэлгийн үнэрүүд (/admin/gifts) ба түүний тохиргоо хадгалах (settings.gift), /api/gifts (сагсны сануулга, checkout-ийн сонголт). 2026-11-д болиулсан тул код үлдээж тугаар хаав (0203). Хаалттай үед хэрэглэгч бэлэг сонгох боломжгүй; place_order нь settings.gift.enabled-ийг өөрөө шалгадаг.",
  },
  label_print: {
    label: "Хүргэлтийн шошго хэвлэх",
    description:
      "Админ → Захиалга: баталгаажсан захиалгуудыг сонгоод Niimbot хэвлэгчээр (Web Bluetooth, Chrome/Edge/Android) хаягийн шошго (45×60, утас, хаяг, тэмдэглэл, лого) ба усны шошго (40×15, брэнд + нэр, сав бүрт) хэвлэх (/api/admin/orders/label-items); хэвлэсэн цагийг orders.label_printed_at (хаяг) ба perfume_label_printed_at (ус, 0202)-д тэмдэглэнэ (/api/admin/orders/label-printed); захиалгын дэлгэрэнгүйд «Шошго» хэсэг, хэвлэлтийг «Зогсоох». iPhone/Safari дэмжихгүй. Хаалттай үед товч, багана харагдахгүй, юу ч бичигдэхгүй.",
  },
  packshot_cutout: {
    label: "Тунгалаг фонтой барааны зураг",
    description:
      "Барааны карт ба барааны хуудасны галерей (lightbox-ийг оролцуулан) cutout зургийг (product_images.cutout_url, 0206) нэг өнгийн фон дээр ёроолоор нь тэгшилж харуулна. Шинэ барааны үндсэн зураг тугаас үл хамааран AI cutout (gpt-image-2.6-sunburst) — сүүдэртэй packshot үүсгэхээ больсон; хаалттай үед карт тэр зургийг саарал фон дээр буулгасан хувилбараар нь (url) харуулна. Одоо байгаа бараанд scripts/cutout-products.py, scripts/ai-cutouts.ts → pnpm db:upload-cutouts-*. Collection/hero/note зураг хамаарахгүй.",
  },
  note_images: {
    label: "Нотын зураг",
    description:
      "Барааны хуудасны «Үнэрийн нот»-ыг зурагтай chip болгоно (зөвхөн админ баталсан зураг). Админ → Каталог → Нотууд (/admin/notes, /api/admin/notes/*): AI-аар зураг үүсгэх (3×3 тор), батлах, нэр солих/нэгтгэх (rename_note RPC, 0208). Бараа хадгалахад шинэ нот толь дээр нэмэгдэж зураг нь үүснэ; «Нот шалгах» ойролцоо нэрийг санал болгоно.",
  },
  sms_otp: {
    label: "SMS код (WeSend)",
    description:
      "Бүртгүүлэх, нууц код сэргээх, нууц код солихдоо хэрэглэгч өөрөө 144773 руу SMS илгээхийн (verify.mn) оронд манай илгээсэн 6 оронтой кодыг оруулна (WeSend Verify): /api/auth/otp/send, /api/auth/otp/check, /api/wesend/webhook (кредит багассан мэдэгдэл), verify_mn_sessions.provider/intent (0205). WeSend алдаа өгвөл (кредит дууссан, дэмжигдээгүй дугаар г.м.) хэрэглэгчид verify.mn-ээр үргэлжлүүлэх товч гарна. Хаалттай үед хуучин verify.mn урсгал, OTP route-ууд 404, юу ч бичигдэхгүй. АНХААР: SMS бүрийг бид төлнө (80₮, баярын өдөр ×2).",
  },
  sms_marketing: {
    label: "Маркетинг SMS (WeSend харилцагч)",
    description:
      "Баталгаажсан утастай хэрэглэгчийг WeSend-ийн харилцагчийн жагсаалтад синк хийнэ (бүртгэл, утас солих, хориглох үед; external_id = user id) — клиент WeSend-ийн dashboard-аас сурталчилгаа илгээнэ (WeSend 09:00–21:00-д л явуулна). Профайл дээр «Урамшууллын SMS» унтраалт (купон дуусах SMS-ийг ч зогсооно) → /api/account/sms-marketing, profiles.sms_marketing_opt_out_at (0214) → WeSend marketing.sms=false. Одоогийн хэрэглэгчдийг scripts/wesend-sync-contacts.ts-ээр нэг удаа оруулна. Хаалттай үед синк хийхгүй, route 404, юу ч бичигдэхгүй.",
  },
  finance_report: {
    label: "Санхүүгийн тайлан (ашиг-алдагдал)",
    description:
      "Клиентийн «Тайлан 11.11»: Админ → Санхүү (/admin/finance) — сарын Борлуулалт → Орлого → Ашиг → Цэвэр/Боломжит ашиг, барааны зардал зарагдсан ml-ийн хөдөлгөөнт дундаж өртгөөр, материал (уут, хаяг, лац, сав), маркетинг (V point олгосон − зарцуулсан, купон, шагнал), цалин 12%, гараар оруулах зардал (сурталчилгаа, software, цалин), барааны ашгийн хүснэгт; /admin/finance/costs — материалын нөөц ба үнэ, сав/нэмэлт барааны өртөг, үнэртний тооллого (/api/admin/finance/*); захиалгын «Санхүү» хэсэг — хүргэлтийн зардал, буцаалтын хүсэлт, дахин хүргэлт (/api/admin/orders/[id]/finance). Төлбөр орох мөчийн өртөг, материалын snapshot ба материалын нөөцийн хөдөлгөөн (orders_finance trigger, 0218). Хаалттай үед хуудас, route 404, trigger юу ч бичихгүй; нөөц нөхөхөд 1ml-ийн дундаж өртөг (inventory.avg_cost_ml) тугаас үл хамааран шинэчлэгдэнэ. Нээхээс өмнө: материалын тоо, үнэртний тооллого.",
  },
  sms_coupon_expiry: {
    label: "Купон дуусах SMS сануулга",
    description:
      "Хувийн купон дуусахаас 3 хоногийн өмнө WeSend-ээр SMS (апп доторх сануулгатай ижил купонууд, 0174). Vercel cron /api/cron/coupon-expiry-sms өдөр бүр УБ 11:00; claim_coupon_expiry_sms RPC купоныг тэмдэглэнэ (coupons.expiry_sms_at, 0215). Хэрэглэгч тутамд өдөрт 1 SMS (олон купоныг нэгтгэнэ). «Урамшууллын SMS»-ийг унтраасан, хориглогдсон хэрэглэгчид явахгүй. Хаалттай үед RPC юу ч тэмдэглэхгүй, cron юу ч илгээхгүй. АНХААР: SMS бүр 80₮ (баярын өдөр ×2).",
  },
  sms_usage: {
    label: "SMS зардлын тайлан (WeSend)",
    description:
      "Админы самбарт WeSend-ийн үлдэгдэл, ойр дуусах кредит, ойрын баярын ×2 үнэ (GET /v1/balance, /v1/pricing — 5 мин кэш) ба манай кодын илгээсэн SMS-ийн энэ сарын тоо, зардал (OTP, купон дуусах SMS). Илгээлт бүрийн кредитийг sms_log-д бичнэ (0216). WeSend-ийн самбараас (bulk) илгээсэн сурталчилгааг API харуулдаггүй тул админ картын «Нэмэх»-ээр гараар оруулна (/api/admin/sms-usage, 0217) — бүх зарлага нэг газар. Хаалттай үед карт харагдахгүй, sms_log-д юу ч бичигдэхгүй.",
  },
  packaging_options: {
    label: "Бэлгийн боолтын сонголт",
    description:
      "Checkout-ийн бэлгийн боолт нь бараа биш, захиалгын боолтын сонголт. Админ → «Бэлгийн боолт» (/admin/packaging): боолт бүрийн нэр, зураг, нэгж өртөг (гараар), зарах үнэ, нөөцийн тоо, баярын боолт, харагдах хугацаа; нөөц нэмэх/хасах, хөдөлгөөний түүх (0225). Checkout: нэмэлт барааны «Бэлгийн боодол»-ын оронд боолтын сонголт (/api/packaging-options) — нөөц дууссан боолт харагдахгүй; place_order 1 ширхэг reserve хийж snapshot (нэр, үнэ, өртөг) бичнэ, үнэ нь orders.packaging_fee-ээр total-д; хүргэгдэхэд commit, цуцлагдахад release; санхүүд орлого, өртөг, «Бэлгийн боолт» задаргаа (0226). Хаалттай үед /admin/packaging ба API 404, place_order боолттой хүсэлтийг татгалзана — юу ч хуримтлагдахгүй.",
  },
  coupon_sealed_exclusion: {
    label: "Бүтэн үнэртэнд купонгүй",
    description:
      "Бүтэн (лацтай) үнэртэн купонд хамрагдахгүй: купоны хөнгөлөлт, доод босгыг сагсны бусад мөрийн дүнгээр бодно (validate_coupon_cart, coupon_excluded_extras, place_order_core — 0238); /api/coupons/validate ба /available нь сагсны нэмэлт барааг сангийн үнээр шалгана; бүтэн савны хуудсанд «Купон ашиглах боломжгүй» тэмдэг; сагсны sheet-д бүтэн сав сонгогдсон үед анхааруулгын карт. V point, оноо, шинэ купон олгох босго өөрчлөгдөхгүй. Хаалттай үед купон хуучнаараа бүх сагсны дүнгээр.",
  },
  full_bottle_pool: {
    label: "Бүтэн үнэртний сан",
    description:
      "Бүтэн үнэртэнд мөнгөөрөө орох оролцогчид (сайтын хэрэглэгч биш): Админ → «Бүтэн үнэртний сан» (/admin/full-bottles, /api/admin/full-bottles, зөвхөн super_admin) — оролцогч, balance цэнэглэх/татах, бараа (үнэ, ашгийн %, хугацаа), бараа бүрийн дараалал, автомат дахин оруулалт. Сайтын бүтэн үнэртний хувилбартай холбосон бараа захиалга төлөгдөхөд дарааллын эхний оролцогчид үндсэн мөнгө + ашиг олгоно (fb_orders_paid trigger, 0243). Санхүүгийн тайланд нөлөөлөхгүй. Хаалттай үед хуудас, API 404, RPC FB_DISABLED, trigger юу ч бичихгүй.",
  },
} as const satisfies Record<string, FeatureFlagMeta>;

/**
 * Купон дуусах SMS-ийн нэг cron-д «авах» купоны дээд тоо (0215) — зардлын
 * хамгаалалт; үлдсэн нь маргааш (3 хоногийн цонх).
 */
export const COUPON_EXPIRY_SMS_BATCH = 500;

/**
 * Админы самбарын WeSend карт (туг `sms_usage`) энэ кредитээс доош бол
 * улаанаар анхааруулна. WeSend-ийн `balance.low` webhook-ийн босготой ойролцоо.
 */
export const WESEND_LOW_BALANCE = 5000;

/**
 * SMS OTP (WeSend Verify, туг `sms_otp`). Brand нь SMS-ийн эхэнд «Vonscent:»
 * болж орно — ЗААВАЛ латин: нэг кирилл үсэг бүх мессежийг Unicode (65
 * тэмдэгт/хэсэг) болгож үнийг өсгөж болзошгүй.
 */
export const SMS_OTP = {
  brand: "Vonscent",
  codeLength: 6,
  /** Кодын амьдрах хугацаа (WeSend: 60–600). */
  ttlSec: 300,
  /** Нэг дугаар руу дахин илгээх хүртэл хүлээх хугацаа. */
  resendCooldownSec: 60,
} as const;

/** Арга хэмжээний талбарын урт (0181 check-тэй ижил). */
export const SALE_EVENT_LIMITS = {
  name: 60,
  badgeLabel: 24,
  headline: 80,
  description: 200,
  slugMin: 2,
  slugMax: 60,
  /** Нэг арга хэмжээнд хамгийн олон бараа — каталог ~100 бараатай. */
  products: 500,
} as const;

/** Арга хэмжээний хувь (0181 `sale_event_discounts.pct` check). */
export const SALE_EVENT_MAX_PCT = 90;

/** Badge хоосон үед картан дээр — «Хямдралтай» тэмдэг (task 2.3). */
export const SALE_EVENT_DEFAULT_BADGE = "Хямдралтай";

/**
 * Сайтын дээд гүйдэг зурвасын өнгө (0187 `sale_events.ticker_theme` check-тэй
 * ижил). Өнгө нь globals.css-ийн `[data-ticker=…]` — дурын өнгө биш, бэлэн
 * хослол тул бичиг үргэлж уншигдана. null → `navy`.
 */
export const SALE_EVENT_TICKER_THEMES = [
  "navy",
  "black",
  "gold",
  "red",
  "ivory",
  "blue",
] as const;
export type SaleEventTickerTheme = (typeof SALE_EVENT_TICKER_THEMES)[number];
export const SALE_EVENT_TICKER_DEFAULT: SaleEventTickerTheme = "navy";
export const SALE_EVENT_TICKER_LABEL: Record<SaleEventTickerTheme, string> = {
  navy: "Navy",
  black: "Хар",
  gold: "Алт",
  red: "Улаан",
  ivory: "Цайвар",
  blue: "Хөх",
};

/** Hero-гийн талбарын урт (0182 check-тэй ижил, plan §4.5). */
export const HERO_LIMITS = {
  name: 60,
  eyebrow: 40,
  title: 48,
  description: 140,
  mobileDescription: 70,
  buttonLabel: 22,
  imageAlt: 200,
  catalogQuery: 300,
  path: 300,
} as const;

/** Улирлын баннер (0185) — `heroes.season`. */
export const HERO_SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type HeroSeason = (typeof HERO_SEASONS)[number];

/**
 * Улирлын баннерын өгөгдмөл эхлэх өдөр 'MM-DD' (УБ, studio-ux.md D9). Админ
 * өөрчилж болно; дуусах өдөр байхгүй — дараагийн бэлэн улирал хүртэл.
 */
export const SEASON_HERO_STARTS: Record<HeroSeason, string> = {
  spring: "03-01",
  summer: "06-01",
  autumn: "09-01",
  winter: "12-01",
};

/**
 * Арга хэмжээний студид үүссэн баннерын эрэмбэ (studio-ux.md D6) — тусгай
 * өдрийн баннераас (0) дээгүүр. Админд харагдахгүй.
 */
export const HERO_EVENT_PRIORITY = 10;

/**
 * Баннерын товчны «Дарахад хаашаа очих вэ?» сонголт (studio-ux.md D5). «Энэ
 * арга хэмжээний бараанууд» нь slug-аас хамаарах тул сонгогч өөрөө нэмнэ;
 * «Өөр хуудас…» нь дотоод хаягийн input. `flag` — тэр тугийн ард байгаа
 * хуудас, туг хаалттай бол жагсаалтад гарахгүй.
 */
export const HERO_LINK_PRESETS = [
  {
    key: "catalog",
    label: "Бүх каталог",
    target: { type: "path", href: "/catalog" },
  },
  {
    key: "season-spring",
    label: "Хаврын үнэртэн",
    group: "season",
    target: { type: "season", value: "spring" },
  },
  {
    key: "season-summer",
    label: "Зуны үнэртэн",
    group: "season",
    target: { type: "season", value: "summer" },
  },
  {
    key: "season-autumn",
    label: "Намрын үнэртэн",
    group: "season",
    target: { type: "season", value: "autumn" },
  },
  {
    key: "season-winter",
    label: "Өвлийн үнэртэн",
    group: "season",
    target: { type: "season", value: "winter" },
  },
  {
    key: "new",
    label: "Шинэ бараа",
    target: { type: "catalog", query: "tags=new" },
  },
  {
    key: "build",
    label: "Багц үүсгэх",
    target: { type: "path", href: "/collections/build" },
  },
  {
    key: "gift-cards",
    label: "Бэлгийн карт",
    flag: "gift_cards",
    target: { type: "path", href: "/gift-cards" },
  },
] as const;

/**
 * Hero-гийн зургийн хэмжээ (prompts/hero.md, plan §7.6). Desktop эх 2.8:1
 * (3584×1280), утас 4:3 (2048×1536). Харьцаа ±2%.
 */
export const HERO_IMAGE = {
  desktop: {
    ratio: 2.8,
    minWidth: 2400,
    widths: [1600, 2400, 3200],
    quality: 80,
  },
  // 1536 — AI-ийн «хурдан» хэмжээ (1536×1152) ч орно; том бол 1600 хүртэл.
  mobile: { ratio: 4 / 3, minWidth: 1536, width: 1600, quality: 85 },
  ratioTolerance: 0.02,
} as const;

/**
 * AI hero зураг (0183, plan §8.3) — санамсаргүй зардлаас хамгаалах. Нэг hero-д
 * зэрэг 2 ажил, бүх админд өдөрт 30. `generating` төлөвт `staleMinutes`-ээс
 * удсан ажлыг (функц `maxDuration`-д тасарсан) амжилтгүй гэж үзнэ.
 */
export const HERO_AI_LIMITS = {
  concurrentPerHero: 2,
  perDay: 30,
  staleMinutes: 6,
  extraMax: 500,
} as const;

/** Бэлгийн картын дүн, ₮ (0179 check-тэй ижил). */
export const GIFT_CARD_AMOUNTS = [100000, 200000, 300000, 500000] as const;
export type GiftCardAmount = (typeof GIFT_CARD_AMOUNTS)[number];

/** Талбарын урт (0179 check-тэй ижил). */
export const GIFT_CARD_LIMITS = {
  recipientName: 40,
  fromName: 40,
  message: 150,
} as const;

/**
 * Meta Graph API-ийн хувилбар (Conversions API). v26.0 нь 2026-07-29-нд
 * гарсан; хувилбар нь дараагийнх гарснаас 2 жилийн дараа хаагддаг тул
 * жилд нэг удаа changelog-оос шалгаж ахиулна.
 */
export const META_GRAPH_API_VERSION = "v26.0";

/** Нотын chip зураг (0208): нэг AI дуудлагад зурах торын нэг талын нүд — 3×3 = 9 нот. */
export const NOTE_GRID = 3;
export const NOTE_GRID_CELLS = NOTE_GRID * NOTE_GRID;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;

/** `FEATURE_FLAGS`-ийг түлхүүрээр унших — жагсаалт хоосон үед ч төрөлтэй. */
export const FEATURE_FLAG_META: Readonly<Record<FeatureFlag, FeatureFlagMeta>> =
  FEATURE_FLAGS;

/**
 * «Миний купон» цэсний «Шинэ» тэмдэг (0104) энэ өдрөөс хойш хэнд ч гарахгүй.
 * Өмнө нь ч хэрэглэгч хуудсыг нэг нээмэгц алга болно (`useNewBadge`).
 * Мэдээ бол түр зуурынх — мөнхөд гялалзах тэмдэг анхаарал татахаа больдог.
 */
/**
 * «Миний купон»-д ашигласан / дууссан купон хэдэн хоног харагдах вэ. Дараа нь
 * жагсаалтаас нуугдана (сангаас устахгүй — админы log, тайланд үлдэнэ).
 * Тоолох эхлэл: ашигласан бол сүүлчийн ашиглалт, дууссан бол `ends_at` эсвэл
 * `deactivated_at` (0120).
 */
export const WALLET_HISTORY_DAYS = 30;

/**
 * Хэрэглэгчийн түвшин (0143, feature flag `user_tiers`). Түвшин нь хадгалагдсан
 * утга биш — нийт худалдан авалтаас (төлөгдсөн, цуцлагдаагүй захиалгын
 * купоны дараах барааны дүн, хүргэлтгүй) тухай бүр бодогдоно.
 *
 * ⚠ `minSpend` ба `rate` нь SQL-ийн `tier_rate_for_spend()`-тэй (0143) үсэг
 * үсгээрээ таарах ёстой — оноог сан бодно, энд зөвхөн харуулах.
 * Өсөх дарааллаар.
 */
export const USER_TIERS = [
  { key: "standard", label: "Standard", minSpend: 0, rate: 1 },
  { key: "gold", label: "Gold", minSpend: 1_000_000, rate: 2 },
  { key: "platinum", label: "Platinum", minSpend: 3_000_000, rate: 3 },
  { key: "sapphire", label: "Sapphire", minSpend: 5_000_000, rate: 4 },
  { key: "ruby", label: "Ruby", minSpend: 10_000_000, rate: 5 },
] as const;

export type UserTierKey = (typeof USER_TIERS)[number]["key"];

/** Түвшний хуудасны топ жагсаалтын урт (7 хоног / сар). */
export const TIER_LEADERBOARD_SIZE = 3;

/**
 * Нэмэлт бараа (0145): энгийн барааны зарах боломжтой тоо үүнээс бага
 * буюу тэнцүү бол админд «Цөөхөн» гэж анхааруулна.
 */
export const EXTRAS_LOW_STOCK_QTY = 3;

/**
 * Хэрэглэсэн барааны зөвшөөрөл (extras-shop-plan §18.5) — хоосон шил,
 * үлдэгдэлтэй шил сагсанд байвал checkout дээр заавал. Бүтэн, лацтай шилэнд
 * үгүй. Аль ангилал+горимд хамаарахыг `extra_category_modes.requires_consent`.
 */
/**
 * Зөвшөөрлийн текстийн үндсэн хэсэг. Эхлэлийг сагсны тоогоор
 * (`usedGoodsConsentText`): «Энэ нь …» / «Эдгээр нь …» — холимог сагсанд
 * декантыг ч хэрэглэсэн гэж ойлгохоос сэргийлж, бараа нь нэрээр жагсаалтад.
 */
export const USED_GOODS_CONSENT_BODY =
  "хэрэглэсэн бараа тул шил зурагдсан, элэгдсэн, шүршигч эсвэл таг муудсан " +
  "байж болно. Зөвхөн хувийн хэрэглээ, цуглуулгад зориулж авч байна. " +
  "Дамлан зарах, өөр бараагаар солих эсвэл худал мэдээлэл тараасан нь " +
  "нотлогдвол бүртгэлийг хааж, үүнээс үүдэх хохирлыг манайх хариуцахгүй.";
export const USED_GOODS_CONSENT_LABEL = "Зөвшөөрч байна";

/** «Миний мэдээлэл» (0163) — хязгаарууд SQL-ийн check-тэй таарна. */
export const PROFILE_GENDERS = ["female", "male", "other"] as const;
export type ProfileGender = (typeof PROFILE_GENDERS)[number];
export const PROFILE_GENDER_LABEL: Record<ProfileGender, string> = {
  female: "Эмэгтэй",
  male: "Эрэгтэй",
  other: "Бусад",
};
/**
 * Сэтгэгдлийн зохиогчийн насны ангилал (0198 `review_author_age_group`-тэй
 * таарах ёстой): доод хил орно, дээд хил орохгүй; 13-аас доош бол харуулахгүй.
 */
export const REVIEW_AGE_GROUPS = [
  "13-18",
  "18-25",
  "25-30",
  "30-40",
  "40-50",
  "50+",
] as const;
export type ReviewAgeGroup = (typeof REVIEW_AGE_GROUPS)[number];
export const PROFILE_NAME_MAX = 80;
export const PROFILE_JOB_MAX = 80;
/**
 * «Ажил мэргэжил»-ийн бэлэн сонголтууд — санд энэ шошгоороо (text) хадгалагдана,
 * жагсаалтад байхгүй бол «Бусад»-аар гараар бичнэ.
 */
export const PROFILE_JOB_OPTIONS = [
  "Сурагч",
  "Оюутан",
  "Эмч",
  "Багш",
  "Инженер",
  "Дизайнер",
  "Бизнес эрхлэгч",
  "Менежер",
  "Нягтлан бодогч",
  "Хуульч",
  "Төрийн албан хаагч",
] as const;
export const PROFILE_FAVORITE_PERFUMES_MAX = 3;
export const PROFILE_PERFUME_NAME_MAX = 80;
export const PROFILE_SCENT_PREFS_MAX = 10;
/**
 * `settings.loyalty.profilePoints` байхгүй үеийн утга. 0163-ийн seed 500,
 * 0195 санд 1,000 болгосон (task 8.4, 2026-11-17). Бодит утга нь
 * тохиргоонд — Админ → V point → «Мэдээлэл бөглөсний урамшуулал».
 */
export const DEFAULT_PROFILE_POINTS = 1000;

/**
 * Хар «тайзтай» хуудсууд: агуулга нь бүх темд хар (`.force-black`), тиймээс
 * утасны хөвөгч толгойн товч, доод цэс ч мөн хар болно — цагаан товч хар тайз
 * дээр тасархай харагддаг (азын хүрд, клиент 2026-10-26).
 */
/** Азын хүрдний гранд шагнал (0165): багцын гишүүн бүр энэ хэмжээгээр. */
export const GRAND_BUNDLE_ML = 2;

export const DARK_STAGE_ROUTES: readonly string[] = ["/lucky-wheel"];

export const COUPONS_NEW_BADGE_UNTIL = "2026-11-01T00:00:00+08:00";

/** Мэдэгдлийн хонхны panel — эхний хэдэн мөр (хөнгөн). */
export const NOTIFICATION_PANEL_LIMIT = 10;
/** /account/notifications-ийн хуудасны хэмжээ (API-ийн default ч мөн). */
export const NOTIFICATION_PAGE_SIZE = 20;
/** Хонхны poll-ын давтамж ба кэш шинэ байх хугацаа. */
export const NOTIFICATION_POLL_INTERVAL_MS = 60_000;
export const NOTIFICATION_STALE_MS = 30_000;
/** Poll-ын нэг хариунд буцаах уншаагүй мөрийн дээд хэмжээ. */
export const NOTIFICATION_POLL_FRESH_MAX = 20;
/**
 * Poll-ын цонхыг cursor-оос хэр ухрааж эхлүүлэх вэ — урт transaction-ий
 * хоцорсон мөр, app/сангийн цагийн зөрүүг барина (server.ts).
 */
export const NOTIFICATION_POLL_LOOKBACK_MS = 10 * 60_000;
/** Шинэ мэдэгдлийн toast хэр удаан харагдах вэ. */
export const NOTIFICATION_TOAST_DURATION_MS = 6_000;

/**
 * Лавлах утас ба ажлын цаг — checkout-ын хүргэлтийн тайлбарт (клиент,
 * 2026-12). Админы «store.phone» тохиргоо байвал түүнийг давуу үзнэ.
 */
export const SUPPORT_PHONE = "50553390";
export const SUPPORT_HOURS = "09:00–21:00";

/**
 * `loyalty_ledger.reason` → хэрэглэгч ба админд харагдах нэр (RPC-үүдийн
 * бичдэг утгууд). Шинэ reason нэмбэл энд нэм; танигдаагүй нь түүхий харагдана.
 */
export const LOYALTY_REASON_LABEL: Record<string, string> = {
  earn: "Захиалгаас цугларсан",
  redeem: "Захиалгад ашигласан",
  cancel_reverse: "Захиалга цуцлагдсан",
  cancel_pending: "Цуцлагдсан захиалгын оноо",
  review: "Сэтгэгдлийн урамшуулал",
  profile: "Мэдээлэл бөглөсний урамшуулал",
  gift_card: "Бэлгийн карт",
  spin: "Хүрднээс хожсон",
  spin_cost: "Хүрд эргүүлсэн",
  admin_adjust: "Админ тохируулсан",
};
