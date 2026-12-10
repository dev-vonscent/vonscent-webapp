"use client";

import * as React from "react";
import Link from "next/link";
import {
  ChevronRight,
  Disc3,
  Gift,
  History,
  Lock,
  MessageSquareText,
  ShoppingBag,
  Gem,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { useFeatureFlag } from "@/components/feature-flags";
import { VPointIcon } from "@/components/shared/v-point-icon";
import { VPointMark } from "@/components/shared/v-point-mark";
import { AccountPageHeader } from "@/features/account/components/account-page-header";
import { useMyTier } from "@/features/tiers/use-tier";
import { nextTierOf, tierByKey } from "@/features/tiers/lib";
import { TierBadge } from "@/features/tiers/components/tier-frame";
import { useProfileInfo } from "@/features/profile-info/use-profile-info";
import { useWheelState } from "@/features/lucky-wheel/use-wheel";
import { USER_TIERS } from "@/lib/constants";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useVPointSummary, type VPointSummary } from "../use-v-point";
import { VPointHistoryDialog } from "./v-point-history-dialog";

/** `earnPer` ₮ тутамд `earnPoints` оноо → хувь (1.5 гэх мэтийг хадгална). */
function ratePercent(rules: VPointSummary["rules"]): number {
  return Math.round((rules.earnPoints / rules.earnPer) * 1000) / 10;
}

export function VPointPage() {
  const { data: summary, isPending, isError, refetch } = useVPointSummary();
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const tiersOn = useFeatureFlag("user_tiers");
  const { data: tierSummary } = useMyTier();
  const tier = tierSummary ? tierByKey(tierSummary.tier) : null;

  if (isPending) return <VPointSkeleton />;
  // Алдаа гарвал 0 үлдэгдэл харуулбал оноо нь алга болсон мэт айдас төрүүлнэ.
  if (isError)
    return (
      <div className="space-y-6">
        <AccountPageHeader title="V point" />
        <EmptyState
          surface="muted"
          title="Оноог ачаалж чадсангүй"
          description="Сүлжээгээ шалгаад дахин оролдоно уу."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Дахин оролдох
            </Button>
          }
        />
      </div>
    );

  const points = summary?.points ?? 0;
  const pending = summary?.pending ?? 0;
  const redeemRate = summary?.rules.redeemRate ?? 1;

  return (
    <div className="space-y-6">
      <AccountPageHeader title="V point" />

      {/* Үлдэгдэл */}
      <section
        aria-label="V point-ийн үлдэгдэл"
        className="bg-card border-gold/60 rounded-2xl border p-5 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-gold text-sm font-medium">Боломжит оноо</p>
          {tiersOn && tier && (
            <Link
              href="/account/tier"
              aria-label={`Түвшин: ${tier.label}, захиалгын ${tier.rate}% оноо`}
              className="transition-opacity hover:opacity-80"
            >
              <TierBadge tier={tier.key} />
            </Link>
          )}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <VPointIcon className="text-gold size-10 shrink-0 sm:size-12" />
          <p className="font-serif text-4xl font-semibold tabular-nums sm:text-5xl">
            {formatNumber(points)}
            <VPointMark className="ml-1.5" />
          </p>
        </div>
        <p className="text-muted-foreground mt-2 text-sm">
          {points > 0
            ? `Захиалга хийхдээ ${formatPrice(points * redeemRate)} хүртэл хямдрал болгон ашиглана.`
            : "Цуглуулсан оноогоо захиалга хийхдээ хямдрал болгон ашиглана."}{" "}
          <span className="whitespace-nowrap">
            1<VPointMark className="mx-px" /> = {formatPrice(redeemRate)}
          </span>
        </p>

        {/* Points from an order that could still be cancelled aren't
            spendable yet (todo.md B4) — say so rather than letting the
            balance look wrong. */}
        {pending > 0 && (
          <div className="border-border mt-4 flex items-start gap-2.5 border-t pt-4">
            <Lock
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p className="text-muted-foreground text-sm">
              <span className="text-foreground font-medium tabular-nums">
                +{formatNumber(pending)}
                <VPointMark className="ml-0.5" /> түгжээтэй
              </span>{" "}
              — захиалга хүргэгдсэний дараа нээгдэнэ.
            </p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="outline"
          className="h-11 rounded-xl"
          onClick={() => setHistoryOpen(true)}
        >
          <History className="size-4" aria-hidden="true" />
          Түүх харах
        </Button>
        {tiersOn ? (
          <Button
            asChild
            className="bg-cta text-cta-foreground hover:bg-cta/90 h-11 rounded-xl"
          >
            <Link href="/account/tier">
              <Gem className="size-4" aria-hidden="true" />
              Түвшин ахих
            </Link>
          </Button>
        ) : (
          <Button
            asChild
            className="bg-cta text-cta-foreground hover:bg-cta/90 h-11 rounded-xl"
          >
            <Link href="/catalog">
              <ShoppingBag className="size-4" aria-hidden="true" />
              Дэлгүүр хэсэх
            </Link>
          </Button>
        )}
      </div>

      <EarnOpportunities summary={summary ?? null} tierRate={tier?.rate} />

      <VPointHistoryDialog open={historyOpen} onOpenChange={setHistoryOpen} />
    </div>
  );
}

/**
 * «Оноо цуглуулах боломжууд» — одоо АЖИЛЛАЖ буй (туг нь нээлттэй, дүн нь
 * 0-ээс их) аргуудыг л харуулна. Хаалттай feature-ийн карт prod дээр
 * гарахгүй (CLAUDE.md «feature flag»).
 */
function EarnOpportunities({
  summary,
  tierRate,
}: {
  summary: VPointSummary | null;
  tierRate: number | undefined;
}) {
  const tiersOn = useFeatureFlag("user_tiers");
  const profileInfoOn = useFeatureFlag("profile_info");
  const wheelOn = useFeatureFlag("lucky_wheel");
  const giftCardsOn = useFeatureFlag("gift_cards");
  const moderationOn = useFeatureFlag("review_moderation");
  const { data: tierSummary } = useMyTier();
  const { data: profileInfo } = useProfileInfo();

  // Захиалгын хувь: түвшин асаалттай бол түвшний хувь (0143), эс бөгөөс
  // settings.loyalty-ийн earnPer/earnPoints.
  const orderRate = tiersOn
    ? (tierRate ?? USER_TIERS[0].rate)
    : summary
      ? ratePercent(summary.rules)
      : null;
  const next =
    tiersOn && tierSummary ? nextTierOf(tierByKey(tierSummary.tier)) : null;
  const toNext =
    next && tierSummary ? next.minSpend - tierSummary.lifetimeSpend : 0;

  const reviewPoints = summary?.reviewPoints ?? 0;
  const profileReward = profileInfoOn ? profileInfo?.reward : undefined;
  // Нэг удаагийн урамшуулал — аль хэдийн авсан бол «боломж» биш тул нуух.
  const profileOpen =
    !!profileReward &&
    profileReward.points > 0 &&
    profileReward.claimedPoints == null;

  return (
    <section className="space-y-3" aria-labelledby="earn-heading">
      <h2 id="earn-heading" className="font-serif text-lg font-semibold">
        Оноо цуглуулах боломжууд
      </h2>

      {orderRate !== null && (
        <EarnCard
          href="/catalog"
          icon={ShoppingBag}
          title="Захиалга хийх"
          reward={`${orderRate}%`}
          description={`Төлсөн дүнгийн ${orderRate}% нь оноо болж, захиалга хүргэгдмэгц нээгдэнэ.`}
          hint={
            next && toNext > 0
              ? `${formatPrice(toNext)}-ийн худалдан авалт нэмбэл ${next.label} түвшинд ${next.rate}% болно.`
              : undefined
          }
          featured
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {reviewPoints > 0 && (
          <EarnCard
            href="/account/orders"
            icon={MessageSquareText}
            title="Сэтгэгдэл бичих"
            reward={`+${formatNumber(reviewPoints)}`}
            description={
              moderationOn
                ? "Худалдаж авсан үнэртэндээ 100+ тэмдэгттэй сэтгэгдэл бичээрэй — батлагдмагц олгоно."
                : "Худалдаж авсан үнэртэн бүрдээ сэтгэгдэл бичээрэй."
            }
          />
        )}
        {profileOpen && (
          <EarnCard
            href="/account/info"
            icon={UserRound}
            title="Мэдээллээ бөглөх"
            reward={`+${formatNumber(profileReward.points)}`}
            description="Миний мэдээллийг бүрэн бөглөвөл нэг удаа олгоно."
          />
        )}
        {wheelOn && <WheelEarnCard />}
        {giftCardsOn && (
          <EarnCard
            href="/account/gift-cards"
            icon={Gift}
            title="Бэлгийн карт"
            reward="Бүтэн дүнгээр"
            description="Танд ирсэн бэлгийн картын кодоо оруулбал картын дүн бүхэлдээ оноо болно."
          />
        )}
      </div>
    </section>
  );
}

/** Хүрд «Идэвхтэй» биш эсвэл шагналгүй бол карт гарахгүй (WheelEntryCard-тай ижил). */
function WheelEarnCard() {
  const { data: state } = useWheelState();
  if (!state?.enabled || state.prizes.length === 0) return null;
  const ready = state.freeReady || state.orderSpins > 0;
  return (
    <EarnCard
      href="/lucky-wheel"
      icon={Disc3}
      title="Азын хүрд"
      reward={ready ? "Эрх бэлэн" : "Шагнал"}
      highlight={ready}
      description="Хүрд эргүүлж V point, купон, багц ус хожих боломжтой."
    />
  );
}

function EarnCard({
  href,
  icon: Icon,
  title,
  reward,
  description,
  hint,
  featured,
  highlight,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  reward?: string;
  description: string;
  /** Хоёрдогч мөр (ж: дараагийн түвшин) — тайлбарыг нэг урт өгүүлбэр болгохгүй. */
  hint?: string;
  featured?: boolean;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "bg-card hover:bg-accent group flex items-start gap-4 rounded-2xl p-4 transition-colors",
        featured && "border-gold/40 border sm:p-5",
      )}
    >
      <span className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="font-medium">{title}</span>
          {reward && (
            <span
              className={cn(
                "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums",
                highlight
                  ? "bg-cta text-cta-foreground"
                  : "bg-secondary text-gold-strong",
              )}
            >
              {reward}
            </span>
          )}
        </span>
        <span className="text-muted-foreground mt-1 block text-sm">
          {description}
        </span>
        {hint && (
          <span className="text-foreground mt-1.5 flex items-center gap-1.5 text-xs font-medium">
            <Gem className="size-3.5 shrink-0" aria-hidden="true" />
            {hint}
          </span>
        )}
      </span>
      <ChevronRight
        className="text-muted-foreground mt-2.5 size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

function VPointSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Ачаалж байна">
      <Skeleton className="h-44 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-10 rounded-xl" />
        <Skeleton className="h-10 rounded-xl" />
      </div>
      <Skeleton className="h-6 w-56" />
      <Skeleton className="h-24 rounded-2xl" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    </div>
  );
}
