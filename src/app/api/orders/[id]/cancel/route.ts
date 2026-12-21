import { NextResponse } from "next/server";
import { revalidateStock } from "@/lib/cache";
import { stockScopeForOrder } from "@/lib/orders/stock-scope";
import { env, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { callRpc } from "@/lib/supabase/rpc";
import { cancelOrderInvoice } from "@/lib/payments/cancel-invoice";
import { isOrderEditable } from "@/lib/time";
import { sendEmail, STORE_INBOX, renderEmail } from "@/lib/email";
import { formatPrice } from "@/lib/format";
import { sendOrderCustomerEmail } from "@/lib/notify/customer-email";
import type { OrderRow } from "@/db/types";

/**
 * Customer-initiated cancellation. Allowed only while the order is still
 * `pending` or `confirmed`; releases the reserved inventory via cancel_order.
 *
 * Зөвхөн ТӨЛӨӨГҮЙ захиалга (клиент, 2026-10-26): төлсөн захиалгыг хэрэглэгч
 * өөрөө цуцлахгүй — шаардлагатай бол пэйж чат/утсаар, админ цуцална.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!isSupabaseConfigured) {
    return NextResponse.json({ demo: true });
  }
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "NO_DB" }, { status: 500 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  // RLS lets the owner read their own order; confirm ownership + status.
  const { data } = await supabase
    .from("orders")
    .select(
      "id, user_id, status, payment_status, created_at, deliver_on, order_type",
    )
    .eq("id", id)
    .maybeSingle();
  const order = data as
    | (Pick<
        OrderRow,
        | "id"
        | "user_id"
        | "status"
        | "payment_status"
        | "created_at"
        | "deliver_on"
      > & { order_type: string })
    | null;
  if (!order || order.user_id !== user.id) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  // Бэлгийн картын захиалгыг хэрэглэгч өөрөө цуцлахгүй (клиент,
  // 2026-12-21): төлөөгүй бол 35 минутын дараа «Дараа захиалах» руу өөрөө
  // шилжинэ, төлсөн бол буцаалтгүй (0179 guard).
  if (order.order_type === "gift_card") {
    return NextResponse.json(
      { error: "GIFT_CARD_NOT_CANCELLABLE" },
      { status: 409 },
    );
  }
  if (order.status !== "pending" && order.status !== "confirmed") {
    return NextResponse.json({ error: "NOT_CANCELLABLE" }, { status: 409 });
  }
  if (order.payment_status === "paid") {
    return NextResponse.json(
      { error: "PAID_NOT_CANCELLABLE" },
      { status: 409 },
    );
  }
  // Once the delivery day has begun (00:00 UB) the decants are being prepared
  // for it. A pre-order therefore stays cancellable right up to the midnight
  // before the day it was booked for. Enforced server-side, not just in the UI.
  if (!isOrderEditable(order)) {
    return NextResponse.json({ error: "PAST_CUTOFF" }, { status: 409 });
  }

  // Сесийн клиент рүү унахгүй. `update_order_status` нь мл, оноо, купоныг
  // буцаадаг тул 0088-аас хойш `anon`/`authenticated`-д хаалттай — fallback
  // нь ажиллахаа больсон бөгөөд чимээгүй амжилтгүй болохоос ил алдаа дээр.
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "NO_DB" }, { status: 500 });
  }
  const { error: cancelError } = await callRpc(admin, "update_order_status", {
    p_order: id,
    p_status: "cancelled",
    p_note: "Хэрэглэгч цуцалсан",
    p_by: user.id,
  });
  // A failed cancellation must not report success (or email the admin).
  if (cancelError) {
    return NextResponse.json({ error: "CANCEL_FAILED" }, { status: 500 });
  }

  // QPay-ийн invoice-ыг ч хаана — эс тэгвээс утсан дээр нээлттэй үлдсэн QR
  // цуцлагдсан захиалгад төлбөр оруулж, гараар буцаах ажил үүсгэнэ.
  await cancelOrderInvoice(id);

  // The DB trigger (0032) already dropped an admin_notifications row; the
  // email is a best-effort extra channel. Төлөөгүй тул буцаалт байхгүй.
  const { data: full } = await admin
    .from("orders")
    .select("order_no, contact_name, contact_phone, total")
    .eq("id", id)
    .maybeSingle();
  const o = full as {
    order_no: string;
    contact_name: string | null;
    contact_phone: string | null;
    total: number;
  } | null;
  if (o) {
    const { html, text } = renderEmail({
      preheader: `${o.order_no} — цуцлагдсан захиалга`,
      heading: `Захиалга цуцлагдлаа — ${o.order_no}`,
      paragraphs: ["Хэрэглэгч захиалгаа өөрөө цуцаллаа."],
      lines: [
        { label: "Хэрэглэгч", value: o.contact_name ?? "—" },
        { label: "Утас", value: o.contact_phone ?? "—" },
        { label: "Дүн", value: formatPrice(o.total) },
      ],
      note: "Төлбөр төлөгдөөгүй байсан.",
      cta: {
        label: "Захиалгыг нээх",
        href: `${env.siteUrl}/admin/orders/${id}`,
      },
    });
    await sendEmail({
      to: STORE_INBOX,
      subject: `Захиалга цуцлагдлаа: ${o.order_no}`,
      text,
      html,
    });
  }
  // The customer gets their own copy on the email they registered (if any).
  await sendOrderCustomerEmail(id, "cancelled");

  revalidateStock(await stockScopeForOrder(admin, id));
  return NextResponse.json({ ok: true });
}
