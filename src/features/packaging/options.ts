import type { PackagingMaterialKind } from "@/lib/constants";

/** Сонголтын жорын нэг мөр — материалын одоогийн мэдээлэлтэй. */
export interface PackagingOptionMaterial {
  materialId: string;
  name: string;
  kind: PackagingMaterialKind;
  qty: number;
  /** Нэгж өртөг, ₮ (дундаж). */
  unitCost: number;
  /** Материалын нэмэгдэх үнийн санал, ₮. */
  price: number;
  isActive: boolean;
  /** on_hand − reserved. */
  available: number;
}

/** Админд харуулах боолтын сонголт (0226). */
export interface PackagingOption {
  id: string;
  name: string;
  description: string;
  imageUrl: string | null;
  price: number;
  isSeasonal: boolean;
  visibleFrom: string | null;
  visibleTo: string | null;
  isActive: boolean;
  sort: number;
  copiedFrom: string | null;
  /** Захиалгад орсон тоо — баярын сонголт 0-ээс их бол түгжигдэнэ. */
  orderCount: number;
  materials: PackagingOptionMaterial[];
  updatedAt: string;
}

/** Одоогийн материалын өртгөөр нэг боолтын өртөг (₮, бүхэл). */
export function optionMaterialCost(
  materials: readonly Pick<PackagingOptionMaterial, "qty" | "unitCost">[],
): number {
  return materials.reduce((s, m) => s + Math.round(m.qty * m.unitCost), 0);
}

/** Үнийн санал = материалын санал зарах үнэ × тоо. */
export function optionSuggestedPrice(
  materials: readonly Pick<PackagingOptionMaterial, "qty" | "price">[],
): number {
  return materials.reduce((s, m) => s + m.qty * m.price, 0);
}

/** Баярын сонголт захиалгад орсон бол нэр, үнэ, жор засагдахгүй (0226). */
export function optionLocked(
  o: Pick<PackagingOption, "isSeasonal" | "orderCount">,
) {
  return o.isSeasonal && o.orderCount > 0;
}

export type OptionAvailability =
  | { ok: true }
  | {
      ok: false;
      reason: "inactive" | "not_yet" | "ended" | "material_off" | "sold_out";
    };

/**
 * Checkout-д өнөөдөр (УБ) санал болгох эсэх: идэвхтэй, харагдах хугацаанд,
 * бүх материал идэвхтэй, нөөц хүрэлцэнэ (place_order-ийн шалгалттай ижил).
 */
export function optionAvailability(
  o: Pick<
    PackagingOption,
    "isActive" | "visibleFrom" | "visibleTo" | "materials"
  >,
  today: string,
): OptionAvailability {
  if (!o.isActive) return { ok: false, reason: "inactive" };
  if (o.visibleFrom && today < o.visibleFrom)
    return { ok: false, reason: "not_yet" };
  if (o.visibleTo && today > o.visibleTo) return { ok: false, reason: "ended" };
  if (o.materials.length === 0 || o.materials.some((m) => !m.isActive))
    return { ok: false, reason: "material_off" };
  if (o.materials.some((m) => m.available < m.qty))
    return { ok: false, reason: "sold_out" };
  return { ok: true };
}

export const OPTION_UNAVAILABLE_LABEL: Record<
  Exclude<OptionAvailability, { ok: true }>["reason"],
  string
> = {
  inactive: "Идэвхгүй",
  not_yet: "Хугацаа эхлээгүй",
  ended: "Хугацаа дууссан",
  material_off: "Материал идэвхгүй",
  sold_out: "Материал дууссан",
};
