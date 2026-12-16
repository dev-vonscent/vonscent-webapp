import { cn } from "@/lib/utils";

/**
 * Үлдэгдэлтэй шилний дотор хэр үлдсэнийг ХАРАГДАХААР (2026-12): тоо том,
 * доор нь шилний дүүргэлтийн зураас. 1ml-ийн үнэ харуулахгүй — хэрэглэгчид
 * хэрэггүй гэж үзсэн (клиент). Зураас нь нэг өнгө (gradient-гүй, design.md).
 *
 *   md (барааны хуудас): «Үлдэгдэл  ≈18ml / 100ml» + бүдүүн зураас
 *   sm (карт):           «≈18ml үлдсэн · 100ml» + нимгэн зураас
 */
export function LeftoverMeter({
  remainingMl,
  fullMl,
  size = "sm",
  className,
}: {
  remainingMl: number;
  fullMl: number;
  size?: "sm" | "md";
  className?: string;
}) {
  const pct =
    fullMl > 0 ? Math.min(100, Math.max(0, (remainingMl / fullMl) * 100)) : 0;
  // Маш бага үлдсэн ч зураас харагдана.
  const width = remainingMl > 0 ? Math.max(pct, 3) : 0;
  const label = `${fullMl}ml-ийн шилэнд ойролцоогоор ${remainingMl}ml үлдсэн`;

  return (
    <div className={cn("space-y-1.5", className)}>
      {size === "md" ? (
        <p className="flex items-baseline gap-2">
          <span className="text-muted-foreground text-sm">Үлдэгдэл</span>
          <span className="text-xl font-semibold tabular-nums">
            ≈{remainingMl}ml
          </span>
          <span className="text-muted-foreground text-sm tabular-nums">
            / {fullMl}ml
          </span>
        </p>
      ) : (
        <p className="text-xs tabular-nums">
          <span className="text-foreground font-medium">
            ≈{remainingMl}ml үлдсэн
          </span>
          <span className="text-muted-foreground"> · {fullMl}ml шил</span>
        </p>
      )}
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={fullMl}
        aria-valuenow={remainingMl}
        className={cn(
          "bg-secondary overflow-hidden rounded-full",
          size === "md" ? "h-2 max-w-xs" : "h-1",
        )}
      >
        <div
          className="bg-foreground h-full rounded-full"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}
