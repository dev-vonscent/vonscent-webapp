import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FbPosition } from "../types";

/**
 * Дарааллыг урсгалаар: «1 Altanshagai → 2 Altanshagai → 3 Von Scent».
 * Эхнийх нь (тодруулсан) дараагийн зарагдахад түрүүлж авна. Нэг хүн хэд
 * орсон бол нэр нь тэр хэмжээгээр давтагдана. `focusId` өгвөл бусдыг бүдгэрүүлнэ.
 */
export function QueueFlow({
  queue,
  names,
  focusId,
}: {
  queue: FbPosition[];
  names: Map<string, string>;
  focusId?: string;
}) {
  if (queue.length === 0) return null;
  return (
    <ol
      className="flex flex-wrap items-center gap-1.5"
      aria-label="Дараалал — эхнийх нь түрүүлж авна"
    >
      {queue.map((p, i) => (
        <li key={p.id} className="flex items-center gap-1.5">
          {i > 0 && (
            <ArrowRight
              className="text-muted-foreground size-3.5"
              aria-hidden
            />
          )}
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs",
              i === 0 ? "bg-cta text-cta-foreground" : "bg-secondary",
              focusId && p.participantId !== focusId && "opacity-40",
            )}
            title={i === 0 ? "Дараагийн зарагдахад авна" : undefined}
          >
            <span className="tabular-nums opacity-70">{i + 1}</span>
            {names.get(p.participantId) ?? "—"}
          </span>
        </li>
      ))}
    </ol>
  );
}
