import "server-only";
import { parseSaleBreakdown } from "@/lib/orders/price-breakdown";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import { getProductsByIds } from "@/features/products/api";
import { ensureInvoice } from "@/lib/payments/invoice";
import { isQpayMockMode } from "@/lib/payments/qpay";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getLifetimeSpend } from "@/features/tiers/server";
import { pointsAtTierRate, tierForSpend } from "@/features/tiers/lib";
import {
  parseLoyaltyRules,
  pointsEarnedFor,
  rewardBaseOf,
  reviewPointsOf,
} from "@/lib/loyalty";
import { getOrderGiftCard } from "@/features/gift-cards/server";
import type { PaymentEntry, PaymentLine, PaymentView } from "./types";
import { loadBundleInfo } from "@/lib/orders/bundle-info";
import { buildPaymentRecap, type PaymentItemRow } from "./recap";
import type { PaymentMethod } from "@/db/types";

/**
 * Resolve the payment page from its token.
 *
 * The token, not `order_no`, is the key: order numbers are a sequence
 * (`VS-1000`, `VS-1001`, …) so a page keyed by one would let anybody page
 * through other people's totals and QR codes. The view is also deliberately
 * narrow — no contact name, phone or address — because a payment link may be
 * forwarded to whoever is actually paying. The order's *lines* do belong here:
 * whoever is being asked for money has to see what the money is for.
 *
 * Reads run through the service-role client: `qpay_invoices` is staff-only
 * under RLS, and the token itself is the authorisation.
 */

interface OrderRow {
  id: string;
  order_no: string;
  user_id: string | null;
  subtotal: number;
  gross_subtotal: number | null;
  /** 0189 — арга хэмжээ / хямдралын мөрүүд; хуучин захиалгад null. */
  sale_breakdown?: unknown;
  coupon_code: string | null;
  /** 0199 — хувийн купоны хувь. */
  coupon_pct?: number | null;
  shipping_fee: number;
  discount: number;
  loyalty_used: number;
  total: number;
  status: string;
  payment_method: PaymentMethod;
  payment_status: string;
  deliver_on: string | null;
  /** «Дараа захиалах»-ын хуулбар (0124) — байгаа эсэх нь л хэрэгтэй. */
  checkout_snapshot: unknown;
  omitted_gifts:
    | { product_id: string; reason: "threshold" | "vial" | "stock" }[]
    | null;
  order_type: "goods" | "gift_card";
  reserve_expires_at: string | null;
}

const SELECT =
  "id, order_no, user_id, subtotal, gross_subtotal, sale_breakdown, coupon_code, coupon_pct, shipping_fee, discount, loyalty_used, total, status, payment_method, payment_status, deliver_on, checkout_snapshot, omitted_gifts, order_type, reserve_expires_at";

const ITEM_SELECT =
  "id, line_no, product_id, product_name, brand, ml, qty, unit_price, list_price, line_total, is_sample, is_gift, spin_id, base_price, sale_label, collection_id, collection_name, line_kind, variant_label, image_url";

/**
 * The order's lines, with a product image where the product still exists.
 *
 * `lines` — задгай мөрүүд (Purchase analytics), `entries` — тоймд харагдах
 * мөрүүд: «Миний захиалга»-тай ижил `buildOrderLines` (дан ml ↑ → нэмэлт →
 * багц → бэлэг), багц нэг мөр.
 *
 * Exported because `/order/[token]` (features/order-lookup) renders the same
 * lines under the same privacy rule — one reader, one shape.
 */
export async function paymentLines(
  supabase: NonNullable<ReturnType<typeof createAdminClient>>,
  orderId: string,
): Promise<{ lines: PaymentLine[]; entries: PaymentEntry[] }> {
  const { data } = await supabase
    .from("order_items")
    .select(ITEM_SELECT)
    .eq("order_id", orderId);
  const rows = (data as PaymentItemRow[] | null) ?? [];
  if (rows.length === 0) return { lines: [], entries: [] };

  // Зураг нь `products`-д байгаа — order_items дээр хуулагддаггүй. Бараа
  // хожим устсан бол мөр зурагггүй л харагдана (нэр, дүн нь захиалга дээрээ).
  const ids = [...new Set(rows.map((r) => r.product_id).filter(Boolean))];
  const [products, bundles] = await Promise.all([
    ids.length ? getProductsByIds(ids as string[]) : Promise.resolve([]),
    loadBundleInfo(supabase, rows),
  ]);
  const imageById = new Map(products.map((p) => [p.id, p.image?.url ?? null]));

  return buildPaymentRecap(rows, bundles, imageById);
}

/**
 * Энэ захиалга хэдэн V point авчрах вэ, мөн сэтгэгдэл бичвэл ус бүрт хэд.
 *
 * Оноо нь `mark_order_paid`-д, төлбөр батлагдсаны дараа бичигддэг — энд
 * байгаа нь түүнийг давтан бодож байгаа юм биш, төлөхийн ӨМНӨ «юу
 * хүлээгдэж байна» гэдгийг хэлэх зорилготой (lib/loyalty.ts). Зочны
 * захиалга оноо авахгүй (сэтгэгдэл ч бичиж чадахгүй) тул тохиргоог ч уншихгүй.
 */
async function loyaltyFor(
  supabase: NonNullable<ReturnType<typeof createAdminClient>>,
  order: OrderRow,
): Promise<{ pointsEarned: number; reviewPoints: number }> {
  if (!order.user_id) return { pointsEarned: 0, reviewPoints: 0 };
  const { data } = await supabase
    .from("settings")
    .select("value")
    .eq("key", "loyalty")
    .maybeSingle();
  const value = (data as { value?: unknown } | null)?.value;
  // Оноо QPay-ээр төлсөн дүнгээс (`orders.total`, 0189).
  const base = rewardBaseOf(order.total);
  // Түвшний зарцуулалт (`user_lifetime_spend`, 0212) ч мөн QPay-ээр төлсөн
  // дүн — «энэ захиалгын ӨМНӨХ» нийт дүнг олохдоо ижил суурийг хасна.
  const spend = base;
  // Туг асаалттай бол сан түвшний хувиар бодно (0143) — «энэ захиалгын
  // ӨМНӨХ» нийт дүнгээр: төлөгдсөн бол өөрийг нь хасна.
  if (await isFeatureEnabled("user_tiers")) {
    const lifetime = await getLifetimeSpend(supabase, order.user_id).catch(
      () => null,
    );
    if (lifetime != null) {
      // Бэлгийн картын захиалга ч зарцуулалтад орно (0212).
      const counted =
        order.payment_status === "paid" && order.status !== "cancelled";
      const before = Math.max(lifetime - (counted ? spend : 0), 0);
      return {
        pointsEarned: pointsAtTierRate(base, tierForSpend(before).rate),
        reviewPoints:
          order.order_type === "gift_card" ? 0 : reviewPointsOf(value),
      };
    }
  }
  return {
    pointsEarned: pointsEarnedFor(base, parseLoyaltyRules(value)),
    reviewPoints: order.order_type === "gift_card" ? 0 : reviewPointsOf(value),
  };
}

/** Нэвтэрсэн хэрэглэгч — төлбөрийн хуудсанд хувийн мэдээлэл харуулах эсэх. */
async function sessionUserId(): Promise<string | null> {
  const session = await createClient();
  if (!session) return null;
  const {
    data: { user },
  } = await session.auth.getUser();
  return user?.id ?? null;
}

/**
 * Төлсний дараах дэлгэцийн хувийн хэсэг: түвшний явц, хүрдний эрх.
 * Захиалгын эзэн өөрөө нэвтэрсэн, бэлгийн карт биш захиалгад л.
 */
async function ownerExtras(
  supabase: NonNullable<ReturnType<typeof createAdminClient>>,
  order: OrderRow,
  paid: boolean,
): Promise<PaymentView["owner"]> {
  if (!order.user_id || order.order_type !== "goods") return null;
  if ((await sessionUserId().catch(() => null)) !== order.user_id) return null;
  const userId = order.user_id;

  // Түвшний зарцуулалт = QPay-ээр төлсөн дүн (0212).
  const spend = rewardBaseOf(order.total);
  const [tier, spins] = await Promise.all([
    (async () => {
      if (!(await isFeatureEnabled("user_tiers"))) return null;
      const lifetime = await getLifetimeSpend(supabase, userId).catch(
        () => null,
      );
      if (lifetime == null) return null;
      // Төлөгдсөн бол нийт дүнд аль хэдийн орсон — «өмнөх»-өөс хасна.
      const counted = paid && order.status !== "cancelled";
      return {
        before: Math.max(lifetime - (counted ? spend : 0), 0),
        added: spend,
      };
    })(),
    (async () => {
      // Эрх нь `mark_order_paid`-ийн trigger-ээр олгогдоно — төлөгдөхөөс
      // өмнө тоолох нь худал.
      if (!paid || !(await isFeatureEnabled("lucky_wheel"))) return null;
      const [{ data }, credits] = await Promise.all([
        callRpc<{
          enabled?: boolean;
          orderSpins?: number;
          freeReady?: boolean;
        }>(supabase, "spin_wheel_state", { p_user: userId }),
        supabase
          .from("spin_wheel_credits")
          .select("spins")
          .eq("order_id", order.id),
      ]);
      if (!data?.enabled) return null;
      const earned = (
        (credits.data as { spins: number }[] | null) ?? []
      ).reduce((n, c) => n + (c.spins ?? 0), 0);
      return {
        total: (data.orderSpins ?? 0) + (data.freeReady ? 1 : 0),
        earned,
      };
    })().catch(() => null),
  ]);
  return {
    orderId: order.id,
    tier,
    spins: spins?.total ?? null,
    spinsEarned: spins?.earned ?? 0,
  };
}

export async function getPaymentByToken(
  token: string,
): Promise<PaymentView | null> {
  if (!token) return null;
  const supabase = createAdminClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("orders")
    .select(SELECT)
    .eq("pay_token", token)
    .maybeSingle();
  const order = data as OrderRow | null;
  if (!order) return null;

  const paid = order.payment_status === "paid";
  const cancelled = order.status === "cancelled";
  const { lines, entries } = await paymentLines(supabase, order.id);
  const omitted = order.omitted_gifts ?? [];
  const giftNames = omitted.length
    ? new Map(
        (await getProductsByIds(omitted.map((g) => g.product_id))).map((p) => [
          p.id,
          `${p.brand} ${p.name}`,
        ]),
      )
    : new Map<string, string>();
  const [{ pointsEarned, reviewPoints }, owner] = await Promise.all([
    loyaltyFor(supabase, order),
    ownerExtras(supabase, order, paid),
  ]);
  const giftCard =
    order.order_type === "gift_card" ? await getOrderGiftCard(order.id) : null;

  // An invoice is only worth having while the order can still be paid. Asking
  // QPay for one on a cancelled or already-paid order would create a live
  // invoice nobody should pay.
  let invoice: PaymentView["invoice"] = null;
  if (order.payment_method === "qpay" && !paid && !cancelled) {
    const ensured = await ensureInvoice(supabase, order);
    if (ensured) {
      invoice = {
        invoiceId: ensured.invoiceId,
        amount: ensured.amount,
        qrText: ensured.qrText,
        qrImage: ensured.qrImage,
        shortUrl: ensured.shortUrl,
        deeplinks: ensured.deeplinks,
      };
    }
  }

  return {
    orderNo: order.order_no,
    total: order.total,
    lines,
    entries,
    omittedGifts: omitted.map((g) => ({
      name: giftNames.get(g.product_id) ?? "Бэлгийн дээж",
      reason: g.reason,
    })),
    subtotal: order.subtotal,
    grossSubtotal: order.gross_subtotal,
    saleBreakdown: parseSaleBreakdown(order.sale_breakdown),
    couponCode: order.coupon_code,
    couponPct: order.coupon_pct ?? null,
    shippingFee: order.shipping_fee,
    discount: order.discount,
    loyaltyUsed: order.loyalty_used,
    pointsEarned,
    reviewPoints,
    paymentMethod: order.payment_method,
    paid,
    cancelled,
    // Хуулбаргүй бол хадгалах юм байхгүй — товч гарвал захиалга цуцлагдаад
    // юу ч үлдэхгүй (VS-1086/1087, 2026-10-12).
    canSaveForLater: order.user_id !== null && order.checkout_snapshot !== null,
    deliverOn: order.deliver_on,
    expiresAt: order.reserve_expires_at,
    owner,
    giftCard,
    invoice,
    mock: isQpayMockMode(),
  };
}

/** The order id behind a token — for the status and confirm endpoints. */
export async function orderIdForToken(token: string): Promise<{
  id: string;
  orderNo: string;
  total: number;
  paid: boolean;
  /**
   * "yyyy-MM-dd" (UB). Төлбөр төлөгдөх мөчид `mark_order_paid` (0069) үүнийг
   * ахиулж болох тул төлсний дараа дахин унших нь шинэ өдрийг л буцаана.
   */
  deliverOn: string | null;
} | null> {
  if (!token) return null;
  const supabase = createAdminClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("orders")
    .select("id, order_no, total, payment_status, deliver_on")
    .eq("pay_token", token)
    .maybeSingle();
  const row = data as {
    id: string;
    order_no: string;
    total: number;
    payment_status: string;
    deliver_on: string | null;
  } | null;
  if (!row) return null;
  return {
    id: row.id,
    orderNo: row.order_no,
    total: row.total,
    paid: row.payment_status === "paid",
    deliverOn: row.deliver_on,
  };
}
