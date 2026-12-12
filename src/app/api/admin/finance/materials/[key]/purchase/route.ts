import { NextResponse } from "next/server";
import { callRpc } from "@/lib/supabase/rpc";
import { materialPurchaseSchema } from "@/lib/validators/finance";
import { financeAdminGate, financeRpcError } from "@/features/finance/route";

type Ctx = { params: Promise<{ key: string }> };

/**
 * Материал худалдан авах (0218 `material_purchase`): нөөц нэмэгдэж, нэгжийн
 * өртөг хөдөлгөөнт дунджаар шинэчлэгдэнэ. Огноо нь зөвхөн нээлттэй сар.
 */
export async function POST(req: Request, ctx: Ctx) {
  const gate = await financeAdminGate();
  if ("error" in gate) return gate.error;
  const { key } = await ctx.params;

  const parsed = materialPurchaseSchema.safeParse(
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
    "material_purchase",
    {
      p_key: key,
      p_qty: d.qty,
      p_unit_cost: d.unitCost,
      p_purchased_on: d.purchasedOn,
      p_note: d.note,
      p_by: gate.staff.id,
    },
  );
  if (error || !data)
    return financeRpcError(error?.message, "Хадгалж чадсангүй.");
  return NextResponse.json({ ok: true });
}
