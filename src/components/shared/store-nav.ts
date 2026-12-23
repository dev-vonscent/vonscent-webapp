import type { FeatureFlag } from "@/lib/constants";

/**
 * Storefront navigation — one list for the desktop header row and the mobile
 * drawer, so the two never disagree.
 *
 * An entry with `menu` opens a dropdown panel on desktop instead of being a
 * plain link; the panel's content is rendered on the server and handed to the
 * header by key (see `SiteHeader`'s `menus` prop). The drawer still links
 * straight to `href`.
 *
 * An entry with `flag` shows only while that feature flag is on — «Бүтэн
 * шил», «Нэмэлт бараа» (`extras_shop`) must not lead to a 404 (the pages
 * check the flag themselves too).
 *
 * Size (ml) is a product variant, not a category — never add an `?ml=` entry.
 */
export type StoreMenuKey = "catalog";

export interface StoreNavItem {
  href: string;
  label: string;
  hint: string;
  menu?: StoreMenuKey;
  flag?: FeatureFlag;
  /**
   * Шошгоны баруун дээд талд «Шинэ» тэмдэг (header, drawer). Хэрэглэгч
   * `key`-тэй хуудсыг нээмэгц (`MarkSeen`) алга болно. Хугацаа: `flag`-тай
   * мөрөнд тугийг АСААСНААС `days` хоног (өгөгдмөл 30) — нээх өдрийг
   * урьдчилж мэдэх шаардлагагүй; туггүй мөрөнд `until` (ISO) заавал.
   * Мөнхөд гялалзах тэмдэг анхаарал татахаа больдог.
   *
   * Шинэ цэс нэмэхэд: `newBadge: { key: "<хуудас>" }` + тэр хуудсанд
   * `<MarkSeen seenKey="<хуудас>" />`.
   */
  newBadge?: { key: string; days?: number; until?: string };
}

export const STORE_NAV_PRIMARY: readonly StoreNavItem[] = [
  {
    href: "/catalog",
    label: "Каталог",
    hint: "Бүх үнэртэн · 2/5/10/20 мл",
    menu: "catalog",
  },
  { href: "/collections", label: "Бэлэн багц", hint: "Бэлэн багцууд" },
  {
    href: "/collections/build",
    label: "Багц үүсгэх",
    hint: "Дуртай үнэртнүүдээ өөрөө сонго",
  },
  // Quiz нь декант сонгох нэг зам («аль үнэрийг авахаа мэдэхгүй») — багцын
  // хажууд, бүтэн үнэртэн / нэмэлт бараанаас өмнө (2026-12). Баруун талд
  // зөвхөн өөр төрлийн худалдан авалт (бэлгийн карт).
  { href: "/quiz", label: "Үнэрээ олох", hint: "Хэдэн асуултаар тохирохыг ол" },
  // Нэмэлт бараа хоёр хуудас (2026-12 UX): «Бүтэн шил» нь үнэртэн өөрөө,
  // «Нэмэлт бараа» нь хэрэгсэл, хоосон, үлдэгдэлтэй шилний таб. Дэлгэрэнгүй
  // `/extras/[slug]` аль алийг нь тодруулахгүй — `/products/[slug]`
  // «Каталог»-ийг тодруулдаггүйтэй ижил (`isNavActive`).
  {
    href: "/bottles",
    label: "Бүтэн үнэртэн",
    hint: "Нээгээгүй, лацтай шинэ үнэртэн",
    flag: "extras_shop",
    newBadge: { key: "bottles" },
  },
  {
    href: "/extras",
    label: "Нэмэлт бараа",
    hint: "Дагалдах хэрэгсэл, хоосон, үлдэгдэлтэй шил",
    flag: "extras_shop",
    newBadge: { key: "extras" },
  },
];

export const STORE_NAV_SECONDARY: readonly StoreNavItem[] = [
  // gift-cards-plan §5.2 — `extras_shop`-оос бие даасан туг.
  {
    href: "/gift-cards",
    label: "Бэлгийн карт",
    hint: "Хайртай хүндээ үнэрийн сонголт бэлэглэ",
    flag: "gift_cards",
    newBadge: { key: "gift-cards" },
  },
  // Desktop дээр хүрд рүү орох зам зөвхөн нэвтэрсэн хүний профайл цэсэнд
  // байсан тул зочин олдоггүй байв. Хуудас нь зочинд «Нэвтэрч эргүүлэх»
  // гэж харуулдаг тул бүртгүүлэх шалтгаан болно. Утасны drawer-т тайлбар
  // ихтэй тусдаа мөр бий (`mobile-menu.tsx`) — тэнд `MENU_HIDDEN`-ээр давхардуулахгүй.
  {
    href: "/lucky-wheel",
    label: "Азын хүрд",
    hint: "Өдөр бүр үнэгүй эргүүлж купон, оноо, багц үнэртэн хожоорой",
    flag: "lucky_wheel",
  },
];

/** Асаалттай тугтай (эсвэл туггүй) мөрүүд л. */
export function visibleNavItems<T extends StoreNavItem>(
  items: readonly T[],
  flags: ReadonlySet<string>,
): T[] {
  return items.filter((item) => !item.flag || flags.has(item.flag));
}

/**
 * `/collections` is active on bundle pages but not inside the builder.
 * `/extras` нь зөвхөн жагсаалт дээрээ — `/extras/[slug]` нь бүтэн шилний
 * дэлгэрэнгүй ч байж болно.
 */
export function isNavActive(href: string, pathname: string): boolean {
  if (href === "/extras") return pathname === href;
  if (href === "/collections") {
    return (
      pathname.startsWith("/collections") &&
      !pathname.startsWith("/collections/build")
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
