import type { AdminExtra } from "../types";
import { bottleKind } from "./bottle-kind";

/**
 * Админы «Нэмэлт бараа»-гийн таб. Админ бүх барааг хамт хэзээ ч хардаггүй —
 * хэрэгтэй төрөл рүүгээ орж ажилладаг тул «Бүгд» таб байхгүй. Үнэртний
 * гурван шил тус бүр өөр урсгалтай (өртөг, ml түгжээ) тул тусдаа таб;
 * шприц, грамын сав, бэлгийн сав г.м. нэг «Дагалдах хэрэгсэл» табд.
 */
export type ExtraTab = "empty" | "sealed" | "leftover" | "accessory";

export const EXTRA_TABS: readonly {
  value: ExtraTab;
  label: string;
  /** Утсан дээрх богино нэр (тэнцүү өргөнтэй таб). */
  short: string;
  /** «… нэмэх» товчийн нэр. */
  addLabel: string;
  /** Шинэ барааны маягт руу шууд (ангиллын tile-гүй). */
  addHref: string;
}[] = [
  {
    value: "sealed",
    label: "Бүтэн үнэртэн",
    short: "Бүтэн",
    addLabel: "Бүтэн үнэртэн нэмэх",
    addHref: "/admin/extras/new?cat=bottled&mode=local_quantity",
  },
  {
    value: "empty",
    label: "Хоосон шил",
    short: "Хоосон",
    addLabel: "Хоосон шил нэмэх",
    addHref: "/admin/extras/new?cat=empty-bottle",
  },
  {
    value: "leftover",
    label: "Үлдэгдэлтэй шил",
    short: "Үлдэгдэл",
    addLabel: "Үлдэгдэлтэй шил нэмэх",
    addHref: "/admin/extras/new?cat=bottled&mode=leftover_liquid",
  },
  {
    value: "accessory",
    label: "Дагалдах хэрэгсэл",
    short: "Дагалдах",
    addLabel: "Дагалдах хэрэгсэл нэмэх",
    addHref: "/admin/extras/new?group=accessory",
  },
];

/** Анхдагч таб — хуудсанд ороход үргэлж эндээс эхэлнэ (сүүлийн табыг санахгүй). */
export const DEFAULT_EXTRA_TAB: ExtraTab = "sealed";

export function parseExtraTab(v: string | undefined | null): ExtraTab | null {
  return EXTRA_TABS.some((t) => t.value === v) ? (v as ExtraTab) : null;
}

export function extraTab(
  e: Pick<AdminExtra, "categorySlug" | "mode">,
): ExtraTab {
  return bottleKind(e.categorySlug, e.mode) ?? "accessory";
}

/** Нээх таб: URL (`?tab=`), эс бөгөөс «Бүтэн үнэртэн». */
export function initialExtraTab(fromUrl: string | undefined): ExtraTab {
  return parseExtraTab(fromUrl) ?? DEFAULT_EXTRA_TAB;
}
