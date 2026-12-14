import "server-only";
import { PACKAGING_MATERIAL_KINDS } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import {
  toPackagingMaterial,
  type PackagingMaterial,
  type PackagingMaterialRow,
} from "./types";
import type { PackagingOption } from "./options";

/** «Материалын нөөц»-ийн боолтын материалууд (0225), төрөл → эрэмбэ → нэр. */
export async function getPackagingMaterials(): Promise<PackagingMaterial[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("packaging_materials")
    .select("*")
    .order("kind")
    .order("sort")
    .order("name");
  return ((data as PackagingMaterialRow[] | null) ?? []).map(
    toPackagingMaterial,
  );
}

interface OptionRow {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  price: number;
  is_seasonal: boolean;
  visible_from: string | null;
  visible_to: string | null;
  is_active: boolean;
  sort: number;
  copied_from: string | null;
  updated_at: string;
  packaging_option_materials: {
    qty: number;
    packaging_materials: PackagingMaterialRow | null;
  }[];
}

/** Боолтын сонголтууд (0226) жор + захиалгын тоотой. */
export async function getPackagingOptions(): Promise<PackagingOption[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const [{ data }, { data: used }] = await Promise.all([
    supabase
      .from("packaging_options")
      .select("*, packaging_option_materials(qty, packaging_materials(*))")
      .order("is_seasonal")
      .order("sort")
      .order("created_at", { ascending: false }),
    supabase
      .from("order_packaging")
      .select("option_id")
      .not("option_id", "is", null),
  ]);
  const counts = new Map<string, number>();
  for (const r of (used as { option_id: string }[] | null) ?? []) {
    counts.set(r.option_id, (counts.get(r.option_id) ?? 0) + 1);
  }
  return ((data as OptionRow[] | null) ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    imageUrl: r.image_url,
    price: r.price,
    isSeasonal: r.is_seasonal,
    visibleFrom: r.visible_from,
    visibleTo: r.visible_to,
    isActive: r.is_active,
    sort: r.sort,
    copiedFrom: r.copied_from,
    orderCount: counts.get(r.id) ?? 0,
    updatedAt: r.updated_at,
    materials: r.packaging_option_materials
      .filter((pm) => pm.packaging_materials)
      .map((pm) => {
        const m = toPackagingMaterial(pm.packaging_materials!);
        return {
          materialId: m.id,
          name: m.name,
          kind: m.kind,
          qty: pm.qty,
          unitCost: m.unitCost,
          price: m.price,
          isActive: m.isActive,
          available: m.available,
        };
      })
      .sort(
        (a, b) =>
          PACKAGING_MATERIAL_KINDS.indexOf(a.kind) -
          PACKAGING_MATERIAL_KINDS.indexOf(b.kind),
      ),
  }));
}

/** Захиалгын боолтын snapshot (0227) — админы дэлгэрэнгүйд. */
export interface OrderPackagingDetail {
  name: string;
  price: number;
  materialCost: number;
  state: "reserved" | "committed" | "released";
  materials: { name: string; kind: string; qty: number; cost: number }[];
}

export async function getOrderPackaging(
  orderId: string,
): Promise<OrderPackagingDetail | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("order_packaging")
    .select(
      "name, price, material_cost, state, order_packaging_materials(name, kind, qty, cost)",
    )
    .eq("order_id", orderId)
    .maybeSingle();
  const r = data as {
    name: string;
    price: number;
    material_cost: number;
    state: OrderPackagingDetail["state"];
    order_packaging_materials: {
      name: string;
      kind: string;
      qty: number;
      cost: number;
    }[];
  } | null;
  if (!r) return null;
  return {
    name: r.name,
    price: r.price,
    materialCost: r.material_cost,
    state: r.state,
    materials: r.order_packaging_materials,
  };
}
