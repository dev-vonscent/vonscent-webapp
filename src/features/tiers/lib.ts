import { subDays, subMonths } from "date-fns";
import { USER_TIERS, type UserTierKey } from "@/lib/constants";

/**
 * Хэрэглэгчийн түвшний цэвэр тооцоо (0143, feature flag `user_tiers`).
 *
 * Оноог сан бодно (`mark_order_paid` → `tier_rate_for_spend`); энд байгаа нь
 * ЗӨВХӨН харуулах — тиймээс босго, хувь нь SQL-тэй таарах ёстой.
 */

export type UserTier = (typeof USER_TIERS)[number];

/**
 * Түвшин бүрийн нэг цул өнгө — медальон/чулууны металл, өнгөнөөс авсан
 * (явцын bar г.м.). Gradient биш (design.md). Platinum нь цайвар дэвсгэр
 * дээр уусахгүйн тулд бодит металлаас бага зэрэг бараан.
 */
export const TIER_COLOR: Record<UserTierKey, string> = {
  standard: "#9ca3af",
  gold: "#d4a537",
  platinum: "#a9b4c4",
  sapphire: "#1d4fd8",
  ruby: "#b8062c",
};

/** Нийт худалдан авалтад харгалзах түвшин. */
export function tierForSpend(spend: number): UserTier {
  let tier: UserTier = USER_TIERS[0];
  for (const t of USER_TIERS) if (spend >= t.minSpend) tier = t;
  return tier;
}

export function tierByKey(key: UserTierKey): UserTier {
  return USER_TIERS.find((t) => t.key === key) ?? USER_TIERS[0];
}

export function nextTierOf(tier: UserTier): UserTier | null {
  const i = USER_TIERS.findIndex((t) => t.key === tier.key);
  return USER_TIERS[i + 1] ?? null;
}

export interface TierProgress {
  tier: UserTier;
  next: UserTier | null;
  /** Дараагийн түвшин хүртэл үлдсэн ₮ (дээд түвшинд 0). */
  remaining: number;
  /** Одоогийн түвшний доторх явц, 0…1 (дээд түвшинд 1). */
  ratio: number;
}

export function tierProgress(spend: number): TierProgress {
  const tier = tierForSpend(spend);
  const next = nextTierOf(tier);
  if (!next) return { tier, next, remaining: 0, ratio: 1 };
  const span = next.minSpend - tier.minSpend;
  return {
    tier,
    next,
    remaining: Math.max(next.minSpend - spend, 0),
    ratio: Math.min(Math.max((spend - tier.minSpend) / span, 0), 1),
  };
}

/**
 * Түвшний хувиар хуримтлагдах оноо — `mark_order_paid`-ийн
 * `floor(v_base * v_rate / 100)`-ийн хуулбар (lib/loyalty.ts-ийн
 * `pointsEarnedFor`-ийн туг асаалттай үеийн хувилбар).
 */
export function pointsAtTierRate(paidTotal: number, rate: number) {
  // Суурь = QPay-ээр төлсөн дүн (`orders.total`, 0189).
  const base = Math.max(Math.round(paidTotal), 0);
  return Math.floor((base * rate) / 100);
}

/** Топ жагсаалтад харагдах нэр — нэр оруулаагүй бол ерөнхий нэр. */
export function displayName(fullName: string | null | undefined): string {
  return fullName?.trim() || "vonscent гишүүн";
}

export type LeaderboardPeriod = "week" | "month" | "all";

export const LEADERBOARD_PERIODS: readonly {
  key: LeaderboardPeriod;
  label: string;
}[] = [
  { key: "week", label: "Сүүлийн 7 хоног" },
  { key: "month", label: "Сүүлийн 1 сар" },
  { key: "all", label: "Бүх цаг үе" },
];

/**
 * Топ жагсаалтын хугацаа — одоогоос ухраах гулсах цонх (клиент,
 * 2026-10-19): сүүлийн 7 хоног, сүүлийн 1 сар, бүх цаг үе.
 */
export function periodRange(
  period: LeaderboardPeriod,
  now: Date = new Date(),
): { from: Date; to: Date } {
  const to = new Date(now.getTime());
  if (period === "week") return { from: subDays(now, 7), to };
  if (period === "month") return { from: subMonths(now, 1), to };
  return { from: new Date(0), to };
}

/**
 * Захиалгын жагсаалтаас нийт худалдан авалт — `user_lifetime_spend` (0212)-ийн
 * хуулбар: төлөгдсөн, цуцлагдаагүй БҮХ захиалгын QPay-ээр төлсөн дүн
 * (`orders.total` — хүргэлттэй, купон ба V point хассан). Бэлгийн картын
 * захиалга ч орно: картыг зөвхөн мөнгөөр авдаг (клиент, 2026-12-10).
 */
export function lifetimeSpendOf(
  orders: readonly {
    payment_status: string;
    status: string;
    total: number;
  }[],
): number {
  return orders
    .filter((o) => o.payment_status === "paid" && o.status !== "cancelled")
    .reduce((sum, o) => sum + Math.max(o.total ?? 0, 0), 0);
}
