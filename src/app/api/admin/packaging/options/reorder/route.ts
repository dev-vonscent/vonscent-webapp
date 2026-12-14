import { NextResponse } from "next/server";
import { z } from "zod";
import { packagingAdminGate } from "@/features/packaging/route";

const schema = z
  .object({ ids: z.array(z.string().uuid()).min(1).max(100) })
  .strict();

/**
 * Боолтын сонголтын дараалал: `ids`-ийн байрлал = `sort` (0, 1, 2…).
 * Checkout болон админ нэг дарааллаар харуулна. `sort` нь түгжээнд
 * хамаарахгүй тул захиалгад орсон баярын сонголтыг ч зөөж болно.
 */
export async function POST(req: Request) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (
    !parsed.success ||
    new Set(parsed.data.ids).size !== parsed.data.ids.length
  ) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const results = await Promise.all(
    parsed.data.ids.map((id, i) =>
      gate.supabase
        .from("packaging_options")
        .update({ sort: i, updated_by: gate.staff.id })
        .eq("id", id),
    ),
  );
  if (results.some((r) => r.error)) {
    return NextResponse.json(
      { error: "Дараалал хадгалагдсангүй." },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true });
}
