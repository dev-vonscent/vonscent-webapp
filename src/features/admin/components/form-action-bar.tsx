"use client";

import * as React from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Барааны формын доод талд үргэлж харагдах үйлдлийн мөр.
 *
 * - Тунгалаг биш дэвсгэр + тод хил: доор гүйж буй агуулга нэвт харагдаж,
 *   товч хуудастайгаа уусдаг байв.
 * - Алдаа desktop дээр товчны хажууд нэг мөрөнд (мөр өндөрсдөггүй), утсан
 *   дээр товчны дээр. Icon-той тул зөвхөн өнгөөр ялгагдахгүй.
 * - `hint` — алдаагүй үеийн чимээгүй төлөв (ж: хадгалаагүй өөрчлөлт).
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
  hint?: React.ReactNode;
  className?: string;
  /** Товчнууд — эхнийх нь үндсэн үйлдэл. */
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "bg-background border-border sticky bottom-0 z-10 -mx-4 flex flex-col gap-3 border-t px-4 py-3 max-md:pb-[max(env(safe-area-inset-bottom),0.75rem)] md:flex-row md:items-center lg:-mx-8 lg:px-8",
        className,
      )}
    >
      <div className="flex gap-3 max-md:order-last">{children}</div>
      {error ? (
        <p
          ref={errorRef}
          role="alert"
          tabIndex={-1}
          className="bg-destructive/10 text-destructive flex min-w-0 flex-1 items-start gap-2 rounded-md px-3 py-2 text-sm outline-none"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : (
        hint && (
          <p className="text-muted-foreground text-sm max-md:hidden">{hint}</p>
        )
      )}
    </div>
  );
}
