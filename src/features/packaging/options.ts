/** `packaging_options` (0225) мөр. */
export interface PackagingOptionRow {
  id: string;
  name: string;
  image_url: string | null;
  price: number;
  unit_cost: number;
  on_hand: number;
  reserved: number;
  low_threshold: number;
  is_seasonal: boolean;
  visible_from: string | null;
  visible_to: string | null;
  is_active: boolean;
  sort: number;
  updated_at: string;
}

/** Админд харуулах бэлгийн боолт (0225). */
export interface PackagingOption {
  id: string;
  name: string;
  imageUrl: string | null;
  /** Зарах үнэ — захиалгын дүн дээр нэмэгдэнэ, ₮. */
  price: number;
  /** Нэг боолтын өртөг (гараар), ₮. */
  unitCost: number;
  onHand: number;
  reserved: number;
  /** on_hand − reserved (сөрөг биш). */
  available: number;
  lowThreshold: number;
  isSeasonal: boolean;
  visibleFrom: string | null;
  visibleTo: string | null;
  isActive: boolean;
  sort: number;
  /** Захиалгад орсон тоо — 0-ээс их бол устгахгүй, идэвхгүй болгоно. */
  orderCount: number;
  updatedAt: string;
}

export function toPackagingOption(
  r: PackagingOptionRow,
  orderCount = 0,
): PackagingOption {
  return {
    id: r.id,
    name: r.name,
    imageUrl: r.image_url,
    price: r.price,
    unitCost: r.unit_cost,
    onHand: r.on_hand,
    reserved: r.reserved,
    available: Math.max(r.on_hand - r.reserved, 0),
    lowThreshold: r.low_threshold,
    isSeasonal: r.is_seasonal,
    visibleFrom: r.visible_from,
    visibleTo: r.visible_to,
    isActive: r.is_active,
    sort: r.sort,
    orderCount,
    updatedAt: r.updated_at,
  };
}

export type OptionAvailability =
  | { ok: true }
  | { ok: false; reason: "inactive" | "not_yet" | "ended" | "sold_out" };

/**
 * Checkout-д өнөөдөр (УБ) санал болгох эсэх: идэвхтэй, харагдах хугацаанд,
 * нөөцтэй (place_order-ийн шалгалттай ижил). Дууссан боолт харагдахгүй,
 * нөөц нэмэхэд дахин харагдана.
 */
export function optionAvailability(
  o: Pick<
    PackagingOption,
    "isActive" | "visibleFrom" | "visibleTo" | "available"
  >,
  today: string,
): OptionAvailability {
  if (!o.isActive) return { ok: false, reason: "inactive" };
  if (o.visibleFrom && today < o.visibleFrom)
    return { ok: false, reason: "not_yet" };
  if (o.visibleTo && today > o.visibleTo) return { ok: false, reason: "ended" };
  if (o.available < 1) return { ok: false, reason: "sold_out" };
  return { ok: true };
}

export const OPTION_UNAVAILABLE_LABEL: Record<
  Exclude<OptionAvailability, { ok: true }>["reason"],
  string
> = {
  inactive: "Идэвхгүй",
  not_yet: "Хугацаа эхлээгүй",
  ended: "Хугацаа дууссан",
  sold_out: "Дууссан",
};

/** Нөөцийн нүдний төлөв — өнгө дангаараа биш, үгээр (design.md §9). */
export function packagingStockStatus(
  o: Pick<PackagingOption, "available" | "lowThreshold">,
): { text: string; tone: "ok" | "low" | "out" } {
  if (o.available <= 0) return { text: "Дууссан", tone: "out" };
  if (o.available <= o.lowThreshold)
    return { text: `Цөөхөн · ${o.available}`, tone: "low" };
  return { text: String(o.available), tone: "ok" };
}
