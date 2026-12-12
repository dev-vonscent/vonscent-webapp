import { NextResponse } from "next/server";
import { callRpc } from "@/lib/supabase/rpc";
import { materialCountSchema } from "@/lib/validators/finance";
import { financeAdminGate, financeRpcError } from "@/features/finance/route";

type Ctx = { params: Promise<{ key: string }> };

/** Материалын тооллого — үлдэгдлийг тогтооно (0218 `material_set_count`). */
export async function POST(req: Request, ctx: Ctx) {
  const gate = await financeAdminGate();
  if ("error" in gate) return gate.error;
  const { key } = await ctx.params;

  const parsed = materialCountSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const { data, error } = await callRpc<{ ok: boolean }>(
    gate.supabase,
    "material_set_count",
    {
      p_key: key,
      p_count: parsed.data.count,
      p_note: parsed.data.note,
      p_by: gate.staff.id,
    },
  );
  if (error || !data)
    return financeRpcError(error?.message, "Хадгалж чадсангүй.");
  return NextResponse.json({ ok: true });
}
