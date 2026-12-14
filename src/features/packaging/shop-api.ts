import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ubToday } from "@/lib/time";
import { optionAvailability } from "./options";
import { toPackagingMaterial, type PackagingMaterialRow } from "./types";

/** Checkout-д харагдах боолтын сонголт — өртөг, материалгүй. */
export interface ShopPackagingOption {
  id: string;
  name: string;
  description: string;
  imageUrl: string | null;
  price: number;
}

interface Row {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  price: number;
  is_active: boolean;
  visible_from: string | null;
  visible_to: string | null;
  sort: number;
  packaging_option_materials: {
    qty: number;
    packaging_materials: PackagingMaterialRow | null;
  }[];
}

/**
 * Өнөөдөр (УБ) санал болгох боолтууд: идэвхтэй, хугацаандаа, бүх материал
 * идэвхтэй ба нөөц хүрэлцэнэ. Хүснэгтүүд ажилтанд л нээлттэй тул service
 * client — зөвхөн нийтийн талбарыг буцаана. Эцсийн шалгалт place_order-т.
 */
export async function getShopPackagingOptions(): Promise<
  ShopPackagingOption[]
> {
  const supabase = createAdminClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("packaging_options")
    .select(
      "id, name, description, image_url, price, is_active, visible_from, visible_to, sort, packaging_option_materials(qty, packaging_materials(*))",
    )
    .eq("is_active", true)
    .order("is_seasonal", { ascending: false })
    .order("sort")
    .order("created_at", { ascending: false });
  const today = ubToday();
  return ((data as Row[] | null) ?? []).flatMap((r) => {
    const materials = r.packaging_option_materials.flatMap((pm) => {
      if (!pm.packaging_materials) return [];
      const m = toPackagingMaterial(pm.packaging_materials);
      return [{ ...m, materialId: m.id, qty: pm.qty }];
    });
    const a = optionAvailability(
      {
        isActive: r.is_active,
        visibleFrom: r.visible_from,
        visibleTo: r.visible_to,
        materials,
      },
      today,
    );
    return a.ok
      ? [
          {
            id: r.id,
            name: r.name,
            description: r.description,
            imageUrl: r.image_url,
            price: r.price,
          },
        ]
      : [];
  });
}
