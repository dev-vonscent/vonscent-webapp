import { NextResponse } from "next/server";
import { financeExpenseSchema } from "@/lib/validators/finance";
import { monthStart } from "@/features/finance/lib/report";
import { financeAdminGate } from "@/features/finance/route";

type Ctx = { params: Promise<{ id: string }> };

async function expenseId(ctx: Ctx) {
  const { id } = await ctx.params;
  return /^\d+$/u.test(id) ? Number(id) : null;
}

/** Зардлын мөр засах (0218). */
export async function PATCH(req: Request, ctx: Ctx) {
  const gate = await financeAdminGate();
  if ("error" in gate) return gate.error;
  const id = await expenseId(ctx);
  if (id === null)
    return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });

  const parsed = financeExpenseSchema.safeParse(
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
    .from("finance_expenses")
    .update({
      category: d.category,
      label: d.label,
      amount: d.amount,
      month_from: monthStart(d.monthFrom),
      month_to: d.monthTo ? monthStart(d.monthTo) : null,
      note: d.note,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id");
  if (error) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  if (!data?.length)
    return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Зардлын мөр устгах. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const gate = await financeAdminGate();
  if ("error" in gate) return gate.error;
  const id = await expenseId(ctx);
  if (id === null)
    return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });

  const { error } = await gate.supabase
    .from("finance_expenses")
    .delete()
    .eq("id", id);
  if (error) {
    return NextResponse.json({ error: "Устгаж чадсангүй." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
