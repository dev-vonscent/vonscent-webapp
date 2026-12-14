import { NextResponse } from "next/server";
import { z } from "zod";
import { callRpc } from "@/lib/supabase/rpc";
import { packagingOptionSchema } from "@/lib/validators/packaging";
import { packagingAdminGate } from "@/features/packaging/route";
import {
  optionPayload,
  optionRpcError,
} from "@/features/packaging/option-route";

type Ctx = { params: Promise<{ id: string }> };

async function idOf(ctx: Ctx) {
  const { id } = await ctx.params;
  return z.string().uuid().safeParse(id).success ? id : null;
}

/**
 * Боолтын сонголт засах. Захиалгад орсон баярын сонголтын нэр, үнэ, жор
 * түгжээтэй (SQL `OPTION_LOCKED`) — идэвх, хугацаа, эрэмбэ л засагдана.
 */
export async function PUT(req: Request, ctx: Ctx) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const id = await idOf(ctx);
  if (!id)
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  const parsed = packagingOptionSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const { error } = await callRpc<string>(
    gate.supabase,
    "packaging_option_save",
    { p_id: id, p: optionPayload(parsed.data), p_by: gate.staff.id },
  );
  if (error) return optionRpcError(error.message);
  return NextResponse.json({ ok: true });
}

/** Захиалгад ороогүй сонголтыг устгах (орсон бол идэвхгүй болгоно). */
export async function DELETE(_req: Request, ctx: Ctx) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const id = await idOf(ctx);
  if (!id)
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  const { data, error } = await callRpc<boolean>(
    gate.supabase,
    "packaging_option_delete",
    { p_id: id },
  );
  if (error) return optionRpcError(error.message);
  if (!data) return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
