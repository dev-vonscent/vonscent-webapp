import type { PackagingMaterialKind } from "@/lib/constants";

/** `packaging_materials` (0225) мөр. */
export interface PackagingMaterialRow {
  id: string;
  name: string;
  kind: PackagingMaterialKind;
  on_hand: number;
  reserved: number;
  unit_cost: number | string;
  price: number;
  low_threshold: number;
  is_active: boolean;
  note: string;
  sort: number;
  updated_at: string;
}

/** Админд харуулах боолтын материал. */
export interface PackagingMaterial {
  id: string;
  name: string;
  kind: PackagingMaterialKind;
  onHand: number;
  reserved: number;
  /** on_hand − reserved (сөрөг биш). */
  available: number;
  /** Нэгж өртөг, ₮ (дундаж — бутархай байж болно). */
  unitCost: number;
  /** Сонголтод нэмэгдэх үнийн санал, ₮. */
  price: number;
  lowThreshold: number;
  isActive: boolean;
  note: string;
  updatedAt: string;
}

export function toPackagingMaterial(
  r: PackagingMaterialRow,
): PackagingMaterial {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    onHand: r.on_hand,
    reserved: r.reserved,
    available: Math.max(r.on_hand - r.reserved, 0),
    // numeric — PostgREST мөр буцааж болно.
    unitCost: Number(r.unit_cost),
    price: r.price,
    lowThreshold: r.low_threshold,
    isActive: r.is_active,
    note: r.note,
    updatedAt: r.updated_at,
  };
}

/** Нүдний төлөв — өнгө дангаараа биш, үгээр (design.md §9). */
export function packagingMaterialStatus(m: PackagingMaterial): {
  text: string;
  tone: "ok" | "low" | "out" | "muted";
} {
  if (!m.isActive) return { text: "Идэвхгүй", tone: "muted" };
  if (m.available <= 0) return { text: "Дууссан", tone: "out" };
  if (m.available <= m.lowThreshold)
    return { text: `Цөөхөн · ${m.available}`, tone: "low" };
  return { text: String(m.available), tone: "ok" };
}
