import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ubToday } from "@/lib/time";
import { optionAvailability } from "./options";

/** Checkout-д харагдах боолт — өртөг, нөөцгүй. */
export interface ShopPackagingOption {
  id: string;
  name: string;
  imageUrl: string | null;
  price: number;
}

interface Row {
  id: string;
  name: string;
  image_url: string | null;
  price: number;
  is_active: boolean;
  visible_from: string | null;
  visible_to: string | null;
  on_hand: number;
  reserved: number;
}

/**
 * Өнөөдөр (УБ) санал болгох боолтууд: идэвхтэй, хугацаандаа, нөөцтэй.
 * Хүснэгт ажилтанд л нээлттэй тул service client — зөвхөн нийтийн талбарыг
 * буцаана. Эцсийн шалгалт place_order-т.
 */
export async function getShopPackagingOptions(): Promise<
  ShopPackagingOption[]
> {
  const supabase = createAdminClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("packaging_options")
    .select(
      "id, name, image_url, price, is_active, visible_from, visible_to, on_hand, reserved",
    )
    .eq("is_active", true)
    // Checkout-д хямдаас үнэтэй рүү.
    .order("price")
    .order("name");
  const today = ubToday();
  return ((data as Row[] | null) ?? []).flatMap((r) =>
    optionAvailability(
      {
        isActive: r.is_active,
        visibleFrom: r.visible_from,
        visibleTo: r.visible_to,
        available: r.on_hand - r.reserved,
      },
      today,
    ).ok
      ? [
          {
            id: r.id,
            name: r.name,
            imageUrl: r.image_url,
            price: r.price,
          },
        ]
      : [],
  );
}
