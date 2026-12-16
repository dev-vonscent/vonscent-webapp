import { NextResponse } from "next/server";
import { z } from "zod";
import { callRpc } from "@/lib/supabase/rpc";
import { packagingOptionUpdateSchema } from "@/lib/validators/packaging";
import { packagingAdminGate } from "@/features/packaging/route";
import {
  optionColumns,
  optionRpcError,
} from "@/features/packaging/option-route";

type Ctx = { params: Promise<{ id: string }> };

async function idOf(ctx: Ctx) {
  const { id } = await ctx.params;
  return z.string().uuid().safeParse(id).success ? id : null;
}

/**
 * Боолтын нэр, зураг, үнэ, нэгж өртөг, хугацаа, идэвх засах. Захиалгын
 * түүх snapshot-оор (`order_packaging`) тул өөрчлөлт өмнөх захиалгад
 * нөлөөлөхгүй. Нөөцийн тоо энд өөрчлөгдөхгүй — `/stock`-оор.
 */
export async function PUT(req: Request, ctx: Ctx) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const id = await idOf(ctx);
  if (!id)
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  const parsed = packagingOptionUpdateSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const { data, error } = await gate.supabase
    .from("packaging_options")
    .update({
      ...optionColumns(parsed.data),
      updated_at: new Date().toISOString(),
      updated_by: gate.staff.id,
    })
    .eq("id", id)
    .select("id");
  if (error) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  if (!data?.length) {
    return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

/** Захиалгад ороогүй боолтыг устгах (орсон бол идэвхгүй болгоно). */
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
