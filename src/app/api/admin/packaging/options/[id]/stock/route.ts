import { NextResponse } from "next/server";
import { z } from "zod";
import { numAblative } from "@/lib/mn-grammar";
import { callRpc } from "@/lib/supabase/rpc";
import { packagingStockSchema } from "@/lib/validators/packaging";
import { packagingAdminGate } from "@/features/packaging/route";
import { optionRpcError } from "@/features/packaging/option-route";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Боолтын нөөц нэмэх / хасах (0225 `packaging_option_adjust`). Хасалт
 * захиалгад түгжигдсэнээс доош буулгахгүй.
 */
export async function POST(req: Request, ctx: Ctx) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const parsed = packagingStockSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const d = parsed.data;
  const { data, error } = await callRpc<{
    ok: boolean;
    reason?: "BELOW_RESERVED";
    on_hand: number;
    reserved: number;
  }>(gate.supabase, "packaging_option_adjust", {
    p_option: id,
    p_delta: d.mode === "add" ? d.qty : -d.qty,
    p_note: d.note,
    p_by: gate.staff.id,
  });
  if (error || !data) return optionRpcError(error?.message);
  if (!data.ok) {
    return NextResponse.json(
      {
        error: `Хүргэгдээгүй захиалгад ${data.reserved} ширхэг түгжигдсэн тул нөөцийг ${numAblative(data.reserved)} доош буулгах боломжгүй.`,
      },
      { status: 409 },
    );
  }
  return NextResponse.json({
    ok: true,
    current: { onHand: data.on_hand, reserved: data.reserved },
  });
}
