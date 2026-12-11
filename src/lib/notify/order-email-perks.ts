import type { EmailPerk } from "@/lib/email/layout";
import { formatPrice } from "@/lib/format";
import { tierForSpend, tierProgress } from "@/features/tiers/lib";
import type { PaymentView } from "@/features/payment/types";

/**
 * «Захиалга баталгаажлаа» имэйлийн «Танд нээгдсэн боломжууд» хэсэг —
 * төлбөр амжилттай болсон вэб хуудсанд (`PaidState`) харагддаг зүйлсийг
 * ижил дүрмээр: оноо, хүрдний эрх, түвшин, сэтгэгдлийн оноо, купон.
 * Мөр бүр холбогдох хуудас руу линктэй. Тоонууд `features/payment/rewards.ts`-
 * ээс — вэбтэй нэг эх.
 */
export interface PaidPerksInput {
  siteUrl: string;
  /** Бүртгэлтэй хэрэглэгчийн захиалга (`orders.user_id`). */
  isMember: boolean;
  pointsEarned: number;
  reviewPoints: number;
  owner: PaymentView["owner"];
  autoCoupon: { code: string; label: string; expiry: string } | null;
}

export function paidOrderPerks(input: PaidPerksInput): {
  title: string;
  items: EmailPerk[];
} | null {
  const { siteUrl, owner } = input;
  const items: EmailPerk[] = [];

  if (input.autoCoupon) {
    const c = input.autoCoupon;
    items.push({
      title: `Танд ${c.label} хөнгөлөлтийн купон бэлэглэлээ: ${c.code}`,
      body: `Дараагийн захиалгадаа ашиглаарай. ${c.expiry} хүртэл хүчинтэй.`,
      link: input.isMember
        ? { label: "Миний купон", href: `${siteUrl}/account/coupons` }
        : undefined,
    });
  }

  if (input.pointsEarned > 0) {
    const tier = owner?.tier;
    const tierLabel = tier ? tierForSpend(tier.before + tier.added).label : null;
    items.push({
      title: `+${input.pointsEarned.toLocaleString("en-US")} V point нэмэгдлээ`,
      body:
        (tierLabel ? `${tierLabel} түвшний хувиар бодогдлоо. ` : "") +
        "Оноогоо дараагийн худалдан авалтдаа ашиглаарай.",
      link: { label: "Оноогоо харах", href: `${siteUrl}/account/loyalty` },
    });
  }

  // «Нэмэгдлээ» нь ЭНЭ захиалга эрх авчирсан үед л; өмнөх эрх үлдсэн бол
  // «байна» — вэбийнхтэй ижил (клиент, 2026-12-10).
  const spins = owner?.spins ?? 0;
  const spinsEarned = owner?.spinsEarned ?? 0;
  if (spins > 0) {
    items.push({
      title:
        spinsEarned > 0
          ? `Азын хүрд эргүүлэх ${spinsEarned} эрх нэмэгдлээ`
          : `Танд азын хүрд эргүүлэх ${spins} эрх байна`,
      link: { label: "Хүрд эргүүлэх", href: `${siteUrl}/lucky-wheel` },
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
    title: input.isMember ? "Таны урамшуулал" : "Дараагийн худалдан авалтад",
    items,
  };
}
