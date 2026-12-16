import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  toPackagingOption,
  type PackagingOption,
  type PackagingOptionRow,
} from "./options";

/** Бэлгийн боолтууд (0225) захиалгын тоотой. */
export async function getPackagingOptions(): Promise<PackagingOption[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const [{ data }, { data: used }] = await Promise.all([
    supabase
      .from("packaging_options")
      .select("*")
      .order("is_seasonal")
      .order("price")
      .order("name"),
    supabase
      .from("order_packaging")
      .select("option_id")
      .not("option_id", "is", null),
  ]);
  const counts = new Map<string, number>();
  for (const r of (used as { option_id: string }[] | null) ?? []) {
    counts.set(r.option_id, (counts.get(r.option_id) ?? 0) + 1);
  }
  return ((data as PackagingOptionRow[] | null) ?? []).map((r) =>
    toPackagingOption(r, counts.get(r.id) ?? 0),
  );
}

/** Захиалгын боолтын snapshot (0226) — админы дэлгэрэнгүйд. */
export interface OrderPackagingDetail {
  name: string;
  price: number;
  unitCost: number;
  state: "reserved" | "committed" | "released";
}

export async function getOrderPackaging(
  orderId: string,
): Promise<OrderPackagingDetail | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("order_packaging")
    .select("name, price, unit_cost, state")
    .eq("order_id", orderId)
    .maybeSingle();
  const r = data as {
    name: string;
    price: number;
    unit_cost: number;
    state: OrderPackagingDetail["state"];
  } | null;
  if (!r) return null;
  return {
    name: r.name,
    price: r.price,
    unitCost: r.unit_cost,
    state: r.state,
  };
}
