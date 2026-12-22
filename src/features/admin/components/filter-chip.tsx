import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * URL-based filter pill for server-filtered admin lists.
 *
 * `variant="segment"` нь нэг `bg-secondary` хавтас доторх сегментийн хэлбэр:
 * идэвхгүй нь дэвсгэргүй, идэвхтэй нь `bg-cta`. Үндсэн төлвийн шүүлтийг
 * хоёрдогч chip-үүдээс (хугацаа, хүргэх өдөр) нүдээр ялгахад ашиглана.
 */
export function FilterChip({
  label,
  href,
  active,
  variant = "chip",
  count,
}: {
  label: string;
  href: string;
  active: boolean;
  variant?: "chip" | "segment";
  /** Нэрийн хажуугийн тоо (ж: бэлдэх захиалгын тоо). */
  count?: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        // Гүйдэг мөрөнд агшиж олон мөр болохгүй (`shrink-0`, nowrap). URL
        // солих сонголт тул `transition-colors` хэрэглэхгүй (CLAUDE.md).
        "inline-flex shrink-0 items-center gap-1.5 text-xs font-medium whitespace-nowrap",
        variant === "segment"
          ? "min-h-10 rounded-full px-3.5 md:min-h-8"
          : "min-h-11 rounded-full px-3 md:min-h-8",
        active
          ? "bg-cta text-cta-foreground"
          : variant === "segment"
            ? "text-muted-foreground hover:text-foreground"
            : "bg-secondary text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
      {count !== undefined && (
        <span
          className={cn(
            "min-w-5 rounded-full px-1.5 text-center text-[11px]/5  tabular-nums",
            active
              ? "bg-cta-foreground/15 text-cta-foreground"
              : "bg-foreground/10 text-foreground",
          )}
        >
          {count}
        </span>
      )}
    </Link>
  );
}
