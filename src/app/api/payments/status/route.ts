import { NextResponse } from "next/server";
import { z } from "zod";
import { isOrderSavedForLater, orderIdForToken } from "@/features/payment/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyAndMarkOrderPaid } from "@/lib/payments/confirm-order";
import { enforceRateLimit } from "@/lib/rate-limit";

/**
 * Payment status for the `/pay/[token]` poller.
 *
 * Two modes, because the callback cannot be relied on. QPay pings
 * `callback_url` once; if that request is lost, dropped by a cold start, or
 * the site was mid-deploy, the order would sit unpaid forever while the
 * customer stares at a page insisting it is waiting. So:
 *
 *   - default: read `orders.payment_status` (cheap, safe to poll every few
 *     seconds) — this is what the webhook writes;
 *   - `verify=1`: ask QPay itself via `payment/check` first. The page runs
 *     this on a slow interval and on the "check my payment" button, so a
 *     missed callback self-heals within seconds of the customer looking.
 *
 * Keyed by `pay_token`, never `order_no`: order numbers are sequential, and
 * even a leaked boolean per order number is worth not handing out.
 *
 * Төлөгдсөн хариу нь `deliverOn`-г хамт буцаана: `mark_order_paid` (0069) нь
 * хоцорсон төлбөр дээр хүргэх өдрийг ахиулдаг тул хуудсан дээр нээгдэх үед
 * уншсан өдөр хуучирсан байж мэднэ.
 */
const querySchema = z.object({
  token: z.string().min(8).max(128),
  verify: z.enum(["0", "1"]).optional(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = querySchema.safeParse({
    token: url.searchParams.get("token") ?? "",
    verify: url.searchParams.get("verify") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "MISSING_TOKEN" }, { status: 400 });
  }

  // `verify=1` нь QPay руу гадагш дуудлага хийдэг тул токен барьсан хүн ч
  // хязгааргүй байж болохгүй — хуудас өөрөө 3 секунд тутам асуудаг учир
  // хязгаар нь тэрнээс өгөөмөр (constants.ts → RATE_LIMITS.paymentStatus).
  const limited = await enforceRateLimit("paymentStatus", req);
  if (limited) return limited;

  const supabase = createAdminClient();
  if (!supabase) return NextResponse.json({ paid: false, demo: true });

  const order = await orderIdForToken(parsed.data.token);
  if (!order) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (order.paid) {
    return NextResponse.json({ paid: true, deliverOn: order.deliverOn });
  }
  // Цуцлагдсан бол QPay-ээс асуух юм алга. Хуучин төлбөрийн хуудас (Safari
  // back-swipe, router cache) хадгалсан захиалгыг «төлбөр хүлээж байна» гэж
  // харуулахгүйн тулд хадгалагдсан эсэхийг хамт буцаана.
  if (order.cancelled) {
    return NextResponse.json({
      paid: false,
      cancelled: true,
      saved: await isOrderSavedForLater(order.id),
    });
  }

  if (parsed.data.verify === "1") {
    const result = await verifyAndMarkOrderPaid(order.id);
    // NOT_PAID / CHECK_FAILED are both "keep waiting" from the page's side —
    // the distinction only matters in logs, so the shape stays a boolean.
    // ORDER_CANCELLED is the one exception: waiting is pointless, and the
    // customer must be told rather than left watching a spinner.
    if (!result.ok) {
      return NextResponse.json({
        paid: false,
        verified: true,
        cancelled: result.error === "ORDER_CANCELLED",
      });
    }
    // Дахин уншиж байгаа нь зөвхөн өдрийн төлөө: төлбөр батлагдсан мөчид
    // хүргэх өдөр ахисан байж болно.
    const fresh = await orderIdForToken(parsed.data.token);
    return NextResponse.json({
      paid: true,
      verified: true,
      deliverOn: fresh?.deliverOn ?? order.deliverOn,
    });
  }

  return NextResponse.json({ paid: false });
}
