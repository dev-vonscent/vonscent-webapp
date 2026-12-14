import type * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Нөөцийн цонхны (сав, боолтын материал) нийтлэг хэсгүүд: тоон товчоо,
 * дэд дэлгэц рүү орох мөр, «Буцах».
 */

/** Боломжтой тоог томоор (төлөвийн өнгөөр), захиалгад / нийтийг жижгээр. */
export function StockStats({
  available,
  reserved,
  onHand,
  toneClass,
}: {
  /** null — тоо оруулаагүй. */
  available: number | null;
  reserved: number;
  onHand: number | null;
  toneClass?: string;
}) {
  return (
    <dl className="bg-muted/40 grid grid-cols-3 items-end gap-2 rounded-lg px-4 py-3">
      <div>
        <dt className="text-muted-foreground text-xs">Боломжтой</dt>
        <dd
          className={cn(
            "font-semibold tabular-nums",
            available == null ? "text-muted-foreground text-sm" : "text-2xl",
            available != null && toneClass,
          )}
        >
          {available ?? "Тоо оруулаагүй"}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-xs">Захиалгад орсон</dt>
        <dd className="text-sm tabular-nums">{reserved}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-xs">Нийт</dt>
        <dd className="text-sm tabular-nums">{onHand ?? "—"}</dd>
      </div>
    </dl>
  );
}

export function NavRow({
  icon: Icon,
  label,
  hint,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-secondary hover:bg-accent flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors"
    >
      <Icon className="text-muted-foreground size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && (
          <span className="text-muted-foreground block text-xs">{hint}</span>
        )}
      </span>
      <ChevronRight className="text-muted-foreground size-4 shrink-0" />
    </button>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-muted-foreground hover:text-foreground -ml-1 flex min-h-11 items-center gap-1 text-sm font-medium transition-colors"
    >
      <ChevronLeft className="size-4" aria-hidden />
      Буцах
    </button>
  );
}

/** Хөдөлгөөний тоо: хасалт улаан, тоо өөрчлөгдөөгүй (түгжээ) бүдэг. */
export function deltaClass(deltaOnHand: number) {
  return cn(
    "shrink-0 text-right font-medium tabular-nums",
    deltaOnHand < 0 && "text-destructive",
    deltaOnHand === 0 && "text-muted-foreground font-normal",
  );
}
