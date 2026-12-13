import { NextResponse } from "next/server";
import { materialUpdateSchema } from "@/lib/validators/finance";
import { financeAdminGate } from "@/features/finance/route";

type Ctx = { params: Promise<{ key: string }> };

/** Материалын нэр, нэгжийн өртөг, доод тоо, идэвх (0218). */
export async function PATCH(req: Request, ctx: Ctx) {
  const gate = await financeAdminGate();
  if ("error" in gate) return gate.error;
  const { key } = await ctx.params;

  const parsed = materialUpdateSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const d = parsed.data;
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (d.name !== undefined) patch.name = d.name;
  if (d.unitCost !== undefined) patch.unit_cost = d.unitCost;
  if (d.lowThreshold !== undefined) patch.low_threshold = d.lowThreshold;
  if (d.isActive !== undefined) patch.is_active = d.isActive;

  const { data, error } = await gate.supabase
    .from("materials")
    .update(patch)
    .eq("key", key)
    .select("key");
  if (error) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  if (!data?.length)
    return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
