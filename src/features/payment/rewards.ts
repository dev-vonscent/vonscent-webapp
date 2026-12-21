import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { formatPrice } from "@/lib/format";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getLifetimeSpend } from "@/features/tiers/server";
import { pointsAtTierRate, tierForSpend } from "@/features/tiers/lib";
import {
  parseLoyaltyRules,
  pointsEarnedFor,
  rewardBaseOf,
  reviewPointsOf,
} from "@/lib/loyalty";
import type { OrderRewards, PaymentView } from "./types";

/**
 * Захиалгаас хэрэглэгчид нээгдэх боломжууд — V point, хүрдний эрх, купон,
 * түвшний явц, сэтгэгдлийн оноо. Төлбөрийн хуудас (`api.ts`), «Захиалга
 * баталгаажлаа» имэйл (`lib/notify/customer-email.ts`) ба бэлгийн картын
 * баримт (`features/gift-cards/email.ts`) бүгд эндээс уншдаг тул тоо хэзээ
 * ч зөрөхгүй.
 *
 * Төлсний ДАРАА: `orderRewards` — бодитоор олгосныг сангаас (дахин
 * тооцоолохгүй). Төлөхөөс ӨМНӨ: `loyaltyFor` — «юу хүлээгдэж байна» гэсэн
 * урьдчилсан тооцоо, `mark_order_paid`-тэй ижил суурь.
 *
 * Энд эрхийн шалгалт байхгүй: хэнд харуулахыг дуудагч шийднэ (төлбөрийн
 * хуудас — нэвтэрсэн эзэн, имэйл — захиалагчийн өөрийн хаяг).
 */

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export interface RewardOrder {
  id: string;
  user_id: string | null;
  subtotal: number;
  total: number;
  status: string;
  payment_status: string;
  order_type: string;
}

/**
 * Төлсний дараа бодитоор олгосон урамшуулал — `mark_order_paid` ба түүний
 * trigger-ууд бичсэнийг л уншина (0236-ийн `order_paid_rewards_line`-тэй
 * ижил эх):
 *   - V point: `loyalty_ledger` (`reason = 'earn'`, `released`);
 *   - хүрдний эрх: `spin_wheel_credits` (`revoked_at` null), туг `lucky_wheel`;
 *   - купон: `coupons.source_order_id` (идэвхтэй).
 */
/**
 * Сэтгэгдэл бичвэл ус бүрт олгох оноо (0117) — зөвхөн бүртгэлтэй барааны
 * захиалгад (бэлгийн картад ус байхгүй, зочин сэтгэгдэл бичихгүй).
 */
export async function reviewPointsFor(
  supabase: Admin,
  order: Pick<RewardOrder, "user_id" | "order_type">,
): Promise<number> {
  if (!order.user_id || order.order_type === "gift_card") return 0;
  const { data } = await supabase
    .from("settings")
    .select("value")
    .eq("key", "loyalty")
    .maybeSingle();
  return reviewPointsOf((data as { value?: unknown } | null)?.value);
}

export async function orderRewards(
  supabase: Admin,
  orderId: string,
): Promise<OrderRewards> {
  const [ledger, credits, coupons, wheelOn] = await Promise.all([
    supabase
      .from("loyalty_ledger")
      .select("delta")
      .eq("order_id", orderId)
      .eq("reason", "earn")
      .eq("released", true),
    supabase
      .from("spin_wheel_credits")
      .select("spins")
      .eq("order_id", orderId)
      .is("revoked_at", null),
    supabase
      .from("coupons")
      .select("code, type, value, ends_at")
      .eq("source_order_id", orderId)
      .eq("is_active", true)
      .order("created_at")
      .limit(1),
    isFeatureEnabled("lucky_wheel"),
  ]);
  const points = ((ledger.data as { delta: number }[] | null) ?? []).reduce(
    (n, r) => n + (r.delta ?? 0),
    0,
  );
  const spins = wheelOn
    ? ((credits.data as { spins: number }[] | null) ?? []).reduce(
        (n, r) => n + (r.spins ?? 0),
        0,
      )
    : 0;
  const c = (
    coupons.data as
      | { code: string; type: string; value: number; ends_at: string | null }[]
      | null
  )?.[0];
  return {
    points: Math.max(points, 0),
    spins: Math.max(spins, 0),
    coupon: c
      ? {
          code: c.code,
          label: c.type === "percent" ? `${c.value}%` : formatPrice(c.value),
          endsAt: c.ends_at,
        }
      : null,
  };
}

/**
 * Төлөхөөс ӨМНӨХ урьдчилсан тооцоо: энэ захиалга хэдэн V point авчрах вэ,
 * мөн сэтгэгдэл бичвэл ус бүрт хэд («Захиалга хүлээн авлаа» имэйл). Төлсний
 * дараах дэлгэц, имэйл үүнийг БИШ `orderRewards`-ийг уншина.
 *
 * Суурь нь `mark_order_paid`-тэй яг ижил: барааны захиалга `orders.total`
 * (0189), бэлгийн карт `orders.subtotal` (0179-ийн салаа; картад хоёулаа
 * картын дүн). Зочны захиалга оноо авахгүй тул тохиргоог ч уншихгүй.
 */
export async function loyaltyFor(
  supabase: Admin,
  order: RewardOrder,
): Promise<{ pointsEarned: number; reviewPoints: number }> {
  if (!order.user_id) return { pointsEarned: 0, reviewPoints: 0 };
  const { data } = await supabase
    .from("settings")
    .select("value")
    .eq("key", "loyalty")
    .maybeSingle();
  const value = (data as { value?: unknown } | null)?.value;
  // Оноо QPay-ээр төлсөн дүнгээс — `mark_order_paid`-ийн салаа бүртэй ижил.
  const base = rewardBaseOf(
    order.order_type === "gift_card" ? order.subtotal : order.total,
  );
  // Түвшний зарцуулалт (`user_lifetime_spend`, 0212) нь `orders.total` —
  // «энэ захиалгын ӨМНӨХ» нийт дүнг олохдоо ижил суурийг хасна.
  const spend = rewardBaseOf(order.total);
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

/**
 * Захиалгын эзний хувийн хэсэг: түвшний явц. Бүртгэлтэй захиалгад — бараа ч,
 * бэлгийн карт ч (0212: картын төлсөн дүн түвшинд орно). Бусад үед null.
 */
export async function ownerRewards(
  supabase: Admin,
  order: RewardOrder,
  paid: boolean,
): Promise<PaymentView["owner"]> {
  if (!order.user_id) return null;
  const userId = order.user_id;

  // Түвшний зарцуулалт = QPay-ээр төлсөн дүн (0212).
  const spend = rewardBaseOf(order.total);
  const tier = await (async () => {
    if (!(await isFeatureEnabled("user_tiers"))) return null;
    const lifetime = await getLifetimeSpend(supabase, userId).catch(() => null);
    if (lifetime == null) return null;
    // Төлөгдсөн бол нийт дүнд аль хэдийн орсон — «өмнөх»-өөс хасна.
    const counted = paid && order.status !== "cancelled";
    return {
      before: Math.max(lifetime - (counted ? spend : 0), 0),
      added: spend,
    };
  })();
  return { orderId: order.id, tier };
}
