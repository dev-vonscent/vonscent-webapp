"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export type SegmentedTab<T extends string> = {
  value: T;
  label: string;
  /** Утсан дээрх богино нэр — табууд тэнцүү өргөнтэй тул урт нэр багтахгүй. */
  short?: string;
  count?: number;
};

/**
 * Тэнцүү өргөнтэй segmented таб — идэвхтэй дэвсгэр нь шинэ таб руу гулсаж
 * шилждэг (`layoutId`). Купон, захиалгын хуудас хоёулаа үүнийг хэрэглэнэ.
 *
 * Төлөв нь клиент дээр (`onChange`) — серверт хүсэлт явуулдаг линк таб
 * шилжилтийг удаашруулдаг тул өгөгдлөө нэг удаа аваад энд шүүнэ.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  size = "sm",
  className,
}: {
  tabs: readonly SegmentedTab<T>[];
  value: T;
  onChange: (value: T) => void;
  /** `aria-label` — табын мөр юуг ангилж буйг. */
  label: string;
  /**
   * `md` — хуудасны үндсэн таб (track-тайгаа нийт 40px өндөр, инверт
   * идэвхтэй төлөв). `sm` — купон, захиалгын жижиг шүүлтүүр.
   */
  size?: "sm" | "md";
  className?: string;
}) {
  const id = React.useId();
  const reduceMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "bg-secondary flex gap-1 rounded-xl p-1",
        size === "md" ? "text-sm" : "text-xs sm:text-sm",
        className,
      )}
    >
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "relative flex-1 rounded-lg px-1 text-center font-medium whitespace-nowrap sm:px-3",
              // `md`: идэвхтэй нь инверт (`bg-cta`, design.md §7.1) — хар
              // theme дээр `bg-background` нь track-аас бараан тул сул
              // ялгардаг байв. Өнгө шууд солигдоно (transition-colors-гүй):
              // эс бөгөөс инверт шилжилтийн дунд бичиг саарал дээр алга болно.
              size === "md" ? "min-h-8 py-1" : "py-1.5 transition-colors",
              active
                ? size === "md"
                  ? "text-cta-foreground"
                  : "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={`segmented-${id}`}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { type: "spring", bounce: 0.15, duration: 0.35 }
                }
                className={cn(
                  "absolute inset-0 rounded-lg shadow-sm",
                  size === "md" ? "bg-cta" : "bg-background",
                )}
                aria-hidden
              />
            )}
            <span className="relative">
              {t.short ? (
                <>
                  <span className="sm:hidden">{t.short}</span>
                  <span className="hidden sm:inline">{t.label}</span>
                </>
              ) : (
                t.label
              )}
              {t.count != null && t.count > 0 && (
                <span
                  className={cn(
                    "ml-1 tabular-nums",
                    active && size === "md"
                      ? "opacity-70"
                      : "text-muted-foreground",
                  )}
                >
                  {t.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
