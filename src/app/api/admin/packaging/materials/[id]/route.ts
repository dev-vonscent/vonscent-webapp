import { NextResponse } from "next/server";
import { z } from "zod";
import { packagingMaterialUpdateSchema } from "@/lib/validators/packaging";
import { packagingAdminGate } from "@/features/packaging/route";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Материалын нэр, төрөл, нэгж өртөг, нэмэгдэх үнэ, анхааруулах тоо, идэвх
 * (0225). Тоо энд өөрчлөгдөхгүй — `/stock`-оор (хөдөлгөөнтэй).
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const parsed = packagingMaterialUpdateSchema.safeParse(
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
    updated_by: gate.staff.id,
  };
  if (d.name !== undefined) patch.name = d.name;
  if (d.kind !== undefined) patch.kind = d.kind;
  if (d.unitCost !== undefined) patch.unit_cost = d.unitCost;
  if (d.price !== undefined) patch.price = d.price;
  if (d.lowThreshold !== undefined) patch.low_threshold = d.lowThreshold;
  if (d.isActive !== undefined) patch.is_active = d.isActive;
  if (d.note !== undefined) patch.note = d.note;

  const { data, error } = await gate.supabase
    .from("packaging_materials")
    .update(patch)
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
