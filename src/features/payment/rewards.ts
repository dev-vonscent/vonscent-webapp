import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { callRpc } from "@/lib/supabase/rpc";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getLifetimeSpend } from "@/features/tiers/server";
import { pointsAtTierRate, tierForSpend } from "@/features/tiers/lib";
import {
  parseLoyaltyRules,
  pointsEarnedFor,
  rewardBaseOf,
  reviewPointsOf,
} from "@/lib/loyalty";
import type { PaymentView } from "./types";

/**
 * Захиалгаас хэрэглэгчид нээгдэх боломжууд — V point, сэтгэгдлийн оноо,
 * түвшний явц, хүрдний эрх. Төлбөрийн хуудас (`api.ts`) ба «Захиалга
 * баталгаажлаа» имэйл (`lib/notify/customer-email.ts`) хоёулаа эндээс
 * уншдаг тул хоёр дээрх тоо хэзээ ч зөрөхгүй.
 *
 * Энд эрхийн шалгалт байхгүй: хэнд харуулахыг дуудагч шийднэ (төлбөрийн
 * хуудас — нэвтэрсэн эзэн, имэйл — захиалагчийн өөрийн хаяг).
 */

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export interface RewardOrder {
  id: string;
  user_id: string | null;
  total: number;
  status: string;
  payment_status: string;
  order_type: string;
}

/**
 * Энэ захиалга хэдэн V point авчрах вэ, мөн сэтгэгдэл бичвэл ус бүрт хэд.
 *
 * Оноо нь `mark_order_paid`-д, төлбөр батлагдсаны дараа бичигддэг — энд
 * байгаа нь түүнийг давтан бодож байгаа юм биш, төлөхийн ӨМНӨ «юу
 * хүлээгдэж байна» гэдгийг хэлэх зорилготой (lib/loyalty.ts). Зочны
 * захиалга оноо авахгүй (сэтгэгдэл ч бичиж чадахгүй) тул тохиргоог ч уншихгүй.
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

/**
 * Захиалгын эзний хувийн хэсэг: түвшний явц, хүрдний эрх. Бүртгэлтэй,
 * бараа (бэлгийн карт биш) захиалгад л — бусад үед null.
 */
export async function ownerRewards(
  supabase: Admin,
  order: RewardOrder,
  paid: boolean,
): Promise<PaymentView["owner"]> {
  if (!order.user_id || order.order_type !== "goods") return null;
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
