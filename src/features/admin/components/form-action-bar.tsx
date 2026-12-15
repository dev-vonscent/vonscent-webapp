"use client";

import * as React from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Барааны формын доод талд үргэлж харагдах үйлдлийн мөр.
 *
 * Desktop: картуудтай ижил өргөнтэй, доороосоо зайтай хөвөгч карт
 * (`shadow-lift`) — хуудастай уусдаггүй, grid-ээсээ гарахгүй. Зүүн талд
 * төлөв (алдаа / хадгалаагүй өөрчлөлт), баруун талд үйлдэл — үндсэн нь
 * хамгийн баруун талд.
 * Утас: дэлгэцийн доод ирмэгт наалдсан бүтэн өргөнтэй мөр (safe area).
 */
export function FormActionBar({
  error,
  errorRef,
  hint,
  className,
  children,
}: {
  error?: string | null;
  errorRef?: React.Ref<HTMLParagraphElement>;
  /** Алдаагүй үеийн намуухан төлөв (ж: «Хадгалаагүй өөрчлөлт байна»). */
  hint?: React.ReactNode;
  className?: string;
  /** Товчнууд — хоёрдогч нь эхэнд, үндсэн нь сүүлд (баруун талд). */
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10",
        "bg-card border-border -mx-4 border-t px-4 py-3 max-md:pb-[max(env(safe-area-inset-bottom),0.75rem)]",
        "md:shadow-lift md:bottom-4 md:mx-0 md:rounded-xl md:border md:py-3 md:pr-3 md:pl-5",
        className,
      )}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-6">
        {error ? (
          <p
            ref={errorRef}
            role="alert"
            tabIndex={-1}
            className="text-destructive flex min-w-0 items-start gap-2 text-sm outline-none"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{error}</span>
          </p>
        ) : (
          <p className="text-muted-foreground min-w-0 truncate text-sm max-md:hidden">
            {hint}
          </p>
        )}
        <div className="flex shrink-0 gap-2 max-md:[&>*:last-child]:flex-1">
          {children}
        </div>
      </div>
    </div>
  );
}
