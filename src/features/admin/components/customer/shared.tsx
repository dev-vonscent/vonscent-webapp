import { formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** «2026.12.02 · 02:02» — секундгүй (захиалгын хуудастай ижил). */
export function shortDateTime(value: string): string {
  const [date, time = ""] = formatDateTime(value).split(" ");
  return `${date} · ${time.slice(0, 5)}`;
}

export function signed(n: number): string {
  return `${n > 0 ? "+" : ""}${formatNumber(n)}`;
}

export function Delta({ value }: { value: number }) {
  return (
    <span
      className={cn(
        "shrink-0 tabular-nums",
        value >= 0 ? "text-success" : "text-destructive",
      )}
    >
      {signed(value)}
    </span>
  );
}

/** Табын хоосон төлөв — «юу ч алга» ба яагаад. */
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground py-2 text-sm">{children}</p>;
}

/** Табын доторх жагсаалт — мөр ээлжилсэн дэвсгэртэй. */
export const listClass = "hairline-divide text-sm";

/** Табын доторх дэд гарчиг. */
export function SubHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-muted-foreground mt-5 mb-2 text-xs font-medium first:mt-0">
      {children}
    </h3>
  );
}

/**
 * Хэсгийг уншиж чадаагүй — «алга» гэсэн хоосон төлөвөөс ялгана (админ буруу
 * дүгнэлт хийхгүй). Сэргэх арга: хуудсыг дахин ачаалах.
 */
export function LoadError({ what }: { what: string }) {
  return (
    <p role="alert" className="text-destructive py-2 text-sm">
      {what} ачаалж чадсангүй. Хуудсыг дахин ачаална уу.
    </p>
  );
}
