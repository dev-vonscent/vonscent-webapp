import { NextResponse } from "next/server";
import { formatPrice } from "@/lib/format";
import { orderFinanceSchema } from "@/lib/validators/finance";
import { financeAdminGate } from "@/features/finance/route";

/**
 * Захиалгын санхүүгийн тэмдэглэгээ (0218, туг `finance_report`) — staff:
 *   · courier-т төлсөн хүргэлтийн зардал (орон нутгийн дайвар г.м.; null =
 *     анхдагч FINANCE_DELIVERY_COST_DEFAULT),
 *   · буцаалтын хүсэлт (түр тэмдэглэгээ, слайд 15),
 *   · дахин хүргэлтийн тоо (буруу/дутуу хүргэлт — зардал тайланд орохгүй).
 * Өөрчлөлт бүр захиалгын түүхэнд мөр болно.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gate = await financeAdminGate({ superAdmin: false });
  if ("error" in gate) return gate.error;
  const { id } = await params;

  const parsed = orderFinanceSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const d = parsed.data;

  const { data: order } = await gate.supabase
    .from("orders")
    .select("status, order_type, payment_status, return_requested_at")
    .eq("id", id)
    .maybeSingle();
  const o = order as {
    status: string;
    order_type: string;
    payment_status: string;
    return_requested_at: string | null;
  } | null;
  if (!o) return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });
  if (o.order_type !== "goods" || o.payment_status === "unpaid") {
    return NextResponse.json(
      { error: "Төлөгдсөн барааны захиалгад л тэмдэглэнэ." },
      { status: 409 },
    );
  }

  const patch: Record<string, unknown> = {};
  const notes: string[] = [];
  if (d.deliveryCost !== undefined) {
    patch.delivery_cost = d.deliveryCost;
    notes.push(
      d.deliveryCost === null
        ? "Хүргэлтийн зардал: анхдагч"
        : `Хүргэлтийн зардал: ${formatPrice(d.deliveryCost)}`,
    );
  }
  if (d.returnRequested !== undefined) {
    const on = d.returnRequested;
    if (on !== Boolean(o.return_requested_at)) {
      patch.return_requested_at = on ? new Date().toISOString() : null;
      notes.push(
        on ? "Буцаалтын хүсэлт ирсэн" : "Буцаалтын хүсэлтийг цуцалсан",
      );
    }
  }
  if (d.redeliveryCount !== undefined) {
    patch.redelivery_count = d.redeliveryCount;
    notes.push(`Дахин хүргэлт: ${d.redeliveryCount}`);
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ ok: true });

  const { error } = await gate.supabase
    .from("orders")
    .update(patch)
    .eq("id", id);
  if (error) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  await gate.supabase.from("order_status_history").insert({
    order_id: id,
    status: o.status,
    note: notes.join(" · "),
    changed_by: gate.staff.id,
  });
  return NextResponse.json({ ok: true });
}
