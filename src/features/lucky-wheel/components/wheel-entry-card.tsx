"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ChevronRight, Disc3 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { useCountdown, useGrandPrizes, useWheelState } from "../use-wheel";

/**
 * The wheel's entry point on the profile page.
 *
 * It states the one thing the customer wants to know before tapping — is the
 * free spin up yet, and if not, when — so the row is worth reading even when
 * they don't go through. Renders nothing at all while the wheel is off or
 * unavailable: an inert row promising a spin that cannot happen is worse than
 * no row. While the state is being fetched the row already holds its place —
 * it is the first one in the list, so appearing late would push every other
 * row down under the customer's finger.
 */
export function WheelEntryCard({ className }: { className?: string }) {
  const { data: state, isPending } = useWheelState();
  const { data: grand } = useGrandPrizes(Boolean(state?.signedIn));
  // A physical prize waiting on the customer outranks the spin status: it is
  // a real parcel they can still lose to the clock.
  const openPrize = grand?.prizes.find(
    (p) => p.state === "choose" || p.state === "ready",
  );
  const countdown = useCountdown(state?.nextFreeAt);
  const reduced = usePrefersReducedMotion();

  if (isPending) {
    return (
      <Link
        href="/lucky-wheel"
        className={cn(
          "bg-card hover:bg-accent flex items-center gap-4 rounded-xl p-4 transition-colors",
          className,
        )}
      >
        <span className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full">
          <Disc3 className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block font-medium">Азын хүрд</span>
          {/* Төлөвийн мөрийн өндөр (text-xs = 16px) — гарчиг үсрэхгүй. */}
          <span aria-hidden className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-32" />
          </span>
        </span>
        <ChevronRight className="text-muted-foreground ml-auto size-4 shrink-0" />
      </Link>
    );
  }
  if (!state?.enabled || state.prizes.length === 0) return null;

  const freeReady = state.freeReady || countdown.ready;
  const orderSpins = state.orderSpins;
  const ready = freeReady || orderSpins > 0 || Boolean(openPrize);
  const canPay = state.points >= state.spinCost && state.spinCost > 0;

  const status = openPrize
    ? openPrize.state === "choose"
      ? "Гранд шагналаа сонгоорой"
      : openPrize.kind === "product"
        ? "Шагнал дараагийн захиалгад тань орно"
        : "Гранд шагнал дараагийн захиалгад тань орно"
    : freeReady
      ? "Үнэгүй эргэлт бэлэн боллоо"
      : orderSpins > 0
        ? `Захиалгын ${orderSpins} эрх бэлэн байна`
        : canPay
          ? `${state.spinCost.toLocaleString("mn-MN")}V-оор эргүүлэх боломжтой`
          : `Үнэгүй эргэлт ${countdown.label}-ийн дараа`;

  return (
    <Link
      href={openPrize ? "/lucky-wheel#prizes" : "/lucky-wheel"}
      className={cn(
        "bg-card hover:bg-accent flex items-center gap-4 rounded-xl p-4 transition-colors",
        className,
      )}
    >
      <span className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full">
        {/* The icon turns slowly while a spin is waiting — the row's only
            motion, and it stops once there is nothing to collect. */}
        <motion.span
          animate={ready && !reduced ? { rotate: 360 } : { rotate: 0 }}
          transition={
            ready && !reduced
              ? { duration: 8, repeat: Infinity, ease: "linear" }
              : { duration: 0.3 }
          }
          className="flex"
        >
          <Disc3 className={cn("size-4", ready && "text-gold-strong")} />
        </motion.span>
      </span>

      <span className="min-w-0">
        <span className="block font-medium">Азын хүрд</span>
        <span
          className={cn(
            // Нэг мөрөнд — утсан дээр хоёр мөр болж жагсаалт түлхэхгүй.
            "block truncate text-xs tabular-nums",
            ready ? "text-gold-strong" : "text-muted-foreground",
          )}
        >
          {status}
        </span>
      </span>

      <ChevronRight className="text-muted-foreground ml-auto size-4 shrink-0" />
    </Link>
  );
}
