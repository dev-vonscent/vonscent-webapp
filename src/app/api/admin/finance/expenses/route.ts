import { NextResponse } from "next/server";
import { financeExpenseSchema } from "@/lib/validators/finance";
import { monthStart } from "@/features/finance/lib/report";
import { financeAdminGate } from "@/features/finance/route";

/** Гараар оруулах зардал нэмэх (0218, туг `finance_report`) — super_admin. */
export async function POST(req: Request) {
  const gate = await financeAdminGate();
  if ("error" in gate) return gate.error;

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
  const { error } = await gate.supabase.from("finance_expenses").insert({
    category: d.category,
    label: d.label,
    amount: d.amount,
    month_from: monthStart(d.monthFrom),
    month_to: d.monthTo ? monthStart(d.monthTo) : null,
    note: d.note,
    created_by: gate.staff.id,
  });
  if (error) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
