import { NextResponse } from "next/server";
import { unitCostSchema } from "@/lib/validators/finance";
import { financeAdminGate } from "@/features/finance/route";

/**
 * Сав / нэмэлт барааны үндсэн нэгжийн өртөг (0218) — худалдан авалт
 * бүртгэгдээгүй үед барааны зардалд энэ дүнгээр орно.
 */
export async function PATCH(req: Request) {
  const gate = await financeAdminGate();
  if ("error" in gate) return gate.error;

  const parsed = unitCostSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const d = parsed.data;
  // Нөөцийн guard trigger нь зөвхөн тоон багануудыг хамгаална.
  const { data, error } = await gate.supabase
    .from(d.target === "vial" ? "vials" : "extra_variants")
    .update({ unit_cost: d.unitCost })
    .eq("id", d.id)
    .select("id");
  if (error) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  if (!data?.length)
    return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
