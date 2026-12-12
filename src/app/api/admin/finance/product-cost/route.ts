import { NextResponse } from "next/server";
import { revalidateStock } from "@/lib/cache";
import { callRpc } from "@/lib/supabase/rpc";
import { productCostSchema } from "@/lib/validators/finance";
import { financeAdminGate, financeRpcError } from "@/features/finance/route";

/**
 * Үнэртний тооллого (слайд 24, 0218 `finance_set_product_cost`): тоолсон
 * үлдэгдэл ml ба 1ml-ийн өртөг. Үлдэгдэл өөрчлөгдвөл дэлгүүрийн нөөцийн
 * кэшийг цэвэрлэнэ.
 */
export async function POST(req: Request) {
  const gate = await financeAdminGate();
  if ("error" in gate) return gate.error;

  const parsed = productCostSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const d = parsed.data;
  const { data, error } = await callRpc<{ ok: boolean }>(
    gate.supabase,
    "finance_set_product_cost",
    {
      p_product: d.productId,
      p_on_hand_ml: d.onHandMl,
      p_cost_ml: d.costMl,
      p_by: gate.staff.id,
    },
  );
  if (error || !data)
    return financeRpcError(error?.message, "Хадгалж чадсангүй.");

  if (d.onHandMl !== null) {
    const { data: p } = await gate.supabase
      .from("products")
      .select("slug")
      .eq("id", d.productId)
      .maybeSingle();
    const slug = (p as { slug?: string } | null)?.slug;
    if (slug) revalidateStock({ productSlugs: [slug] });
  }
  return NextResponse.json({ ok: true });
}
