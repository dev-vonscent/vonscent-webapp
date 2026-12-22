import type { EmailPerk } from "@/lib/email/layout";
import { formatPrice } from "@/lib/format";
import { tierForSpend, tierProgress } from "@/features/tiers/lib";
import type { OrderRewards, PaymentView } from "@/features/payment/types";
import { NO_REWARDS } from "@/features/payment/no-rewards";

/**
 * Төлбөр баталгаажсан имэйлийн урамшууллын хэсэг — бараа («Захиалга
 * баталгаажлаа») ба бэлгийн картын худалдан авагчийн баримт хоёулаа. Вэбийн
 * «Танд нээгдсэн урамшуулал»-тай (`RewardsPanel`) ижил эх, ижил дараалал:
 * БОДИТООР олгосон хүрдний эрх, V point, купон (`orderRewards`), дараа нь
 * түвшин, сэтгэгдлийн оноо. Мөр бүр холбогдох хуудас руу линктэй.
 *
 * Бэлгийн картын ХҮЛЭЭН АВАГЧИЙН имэйлд үүнийг хэзээ ч бүү дууд —
 * урамшуулал худалдан авагчийнх.
 */
export interface PaidPerksInput {
  siteUrl: string;
  /** Бүртгэлтэй хэрэглэгчийн захиалга (`orders.user_id`). */
  isMember: boolean;
  /** Бодитоор олгосон урамшуулал. Уншиж чадаагүй бол null. */
  rewards: OrderRewards | null;
  reviewPoints: number;
  owner: PaymentView["owner"];
  /**
   * Аль имэйлд — хүрдний мөрийн үг л ялгаатай. Бэлгийн картын худалдан
   * авагчийн баримтад «нэмэгдлээ»; бараа болон вэб «нээгдлээ» хэвээр.
   */
  source?: "goods" | "gift_card";
}

export function paidOrderPerks(input: PaidPerksInput): {
  title: string;
  items: EmailPerk[];
} | null {
  const { siteUrl, owner } = input;
  const rewards = input.rewards ?? NO_REWARDS;
  const items: EmailPerk[] = [];

  if (rewards.spins > 0) {
    items.push({
      title: `Азын хүрд эргүүлэх ${rewards.spins} эрх ${
        input.source === "gift_card" ? "нэмэгдлээ" : "нээгдлээ"
      }`,
      body: "Хүрдээ эргүүлээд бэлэг хожоорой.",
      link: { label: "Азын хүрд эргүүлэх", href: `${siteUrl}/lucky-wheel` },
    });
  }

  if (rewards.points > 0) {
    const tier = owner?.tier;
    const tierLabel = tier ? tierForSpend(tier.before + tier.added).label : null;
    items.push({
      title: `+${rewards.points.toLocaleString("en-US")} V point нэмэгдлээ`,
      body:
        (tierLabel ? `${tierLabel} түвшний хувиар бодогдлоо. ` : "") +
        "Оноогоо дараагийн худалдан авалтдаа ашиглаарай.",
      link: { label: "Дансаа харах", href: `${siteUrl}/account/loyalty` },
    });
  }

  if (rewards.coupon) {
    const c = rewards.coupon;
    const until = c.endsAt
      ? `${new Date(c.endsAt).toLocaleDateString("mn-MN")} хүртэл хүчинтэй.`
      : "Цуцлах хүртэл хүчинтэй.";
    items.push({
      title: `Танд ${c.label} хөнгөлөлтийн купон бэлэглэлээ: ${c.code}`,
      body: `Дараагийн захиалгадаа ашиглаарай. ${until}`,
      link: input.isMember
        ? { label: "Купон харах", href: `${siteUrl}/account/coupons` }
        : undefined,
    });
  }

  if (owner?.tier) {
    const { before, added } = owner.tier;
    const { tier, next, remaining } = tierProgress(before + added);
    const upgraded = tierForSpend(before).key !== tier.key;
    items.push({
      title: upgraded
        ? `Баяр хүргэе! Та ${tier.label} түвшинд дэвшлээ`
        : next
          ? `${next.label} түвшинд хүрэхэд ${formatPrice(remaining)} дутуу`
          : `Та хамгийн дээд ${tier.label} түвшинд байна`,
      body: `Энэ захиалгаар ${formatPrice(added)} нэмэгдлээ.`,
      link: { label: "Түвшин харах", href: `${siteUrl}/account/tier` },
    });
  }

  if (input.reviewPoints > 0 && owner) {
    items.push({
      title: `Сэтгэгдэл үлдээгээд +${input.reviewPoints.toLocaleString("en-US")} V point аваарай`,
      body: "Захиалгаа хүлээн авсны дараа үнэртэн бүрийнхээ талаар сэтгэгдэл бичвэл тус бүрд оноо олгоно.",
      link: {
        label: "Сэтгэгдэл бичих",
        href: `${siteUrl}/account/orders/${owner.orderId}`,
      },
    });
  }

  if (!input.isMember) {
    items.push({
      title: "Бүртгүүлээд V point цуглуулаарай",
      body: "Бүртгэлтэй бол захиалга бүрээс V point цуглуулж, дараагийн худалдан авалтдаа ашиглах боломжтой.",
      link: { label: "Бүртгүүлэх", href: `${siteUrl}/register` },
    });
  }

  if (!items.length) return null;
  return {
    title: input.isMember
      ? "Танд нээгдсэн урамшуулал"
      : "Дараагийн худалдан авалтад",
    items,
  };
}
