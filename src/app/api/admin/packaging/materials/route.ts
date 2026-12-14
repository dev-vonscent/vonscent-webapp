import { NextResponse } from "next/server";
import { callRpc } from "@/lib/supabase/rpc";
import { packagingMaterialCreateSchema } from "@/lib/validators/packaging";
import {
  packagingAdminGate,
  packagingRpcError,
} from "@/features/packaging/route";

/**
 * Боолтын материал үүсгэх (0225). Эхний нөөц өгвөл худалдан авалт болж
 * хөдөлгөөнд бичигдэнэ (тоо зөвхөн `packaging_material_move`-оор).
 */
export async function POST(req: Request) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const parsed = packagingMaterialCreateSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const d = parsed.data;
  const { data, error } = await gate.supabase
    .from("packaging_materials")
    .insert({
      name: d.name,
      kind: d.kind,
      unit_cost: d.unitCost,
      price: d.price,
      low_threshold: d.lowThreshold,
      note: d.note,
      updated_by: gate.staff.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  const id = (data as { id: string }).id;

  if (d.initialQty > 0) {
    const res = await callRpc(gate.supabase, "packaging_material_adjust", {
      p_material: id,
      p_delta: d.initialQty,
      p_unit_cost: d.unitCost,
      p_purchased_on: null,
      p_note: "Эхний нөөц",
      p_by: gate.staff.id,
    });
    if (res.error) return packagingRpcError(res.error.message);
  }
  return NextResponse.json({ ok: true, id });
}
