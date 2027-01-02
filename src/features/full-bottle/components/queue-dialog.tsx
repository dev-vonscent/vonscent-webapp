"use client";

import * as React from "react";
import { ChevronsUp, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { offeringLabel } from "../lib/labels";
import { payoutLabel, profitOf } from "../lib/money";
import { sameOrder } from "../lib/summary";
import type { FbOffering, FbPosition } from "../types";
import { DialogActions } from "./dialog-actions";
import { useFbAction } from "./use-fb-action";

/**
 * Дараалал засах: хүнийг хамгийн урд гаргах, эсвэл дараалаас гаргах (үндсэн
 * мөнгө нь balance-д буцна). «Хадгалах» дарахад нэг дор хадгалагдана.
 */
export function QueueDialog({
  open,
  onOpenChange,
  offering,
  queue,
  names,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offering: FbOffering | null;
  queue: FbPosition[];
  names: Map<string, string>;
}) {
  const { run, busy } = useFbAction();
  const [order, setOrder] = React.useState<FbPosition[]>([]);
  const [removed, setRemoved] = React.useState<Set<string>>(new Set());
  const [error, setError] = React.useState<string>();

  // Нээх бүрт л эхний утга: сервер шинэчлэгдэхэд засварыг дарахгүй.
  const [openedFor, setOpenedFor] = React.useState<string | null>(null);
  const key = open ? (offering?.id ?? null) : null;
  if (key !== openedFor) {
    setOpenedFor(key);
    if (key) {
      setOrder(queue);
      setRemoved(new Set());
      setError(undefined);
    }
  }

  const toFront = (id: string) =>
    setOrder((list) => {
      const p = list.find((x) => x.id === id);
      return p ? [p, ...list.filter((x) => x.id !== id)] : list;
    });
  const toggleRemove = (id: string) =>
    setRemoved((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const keep = order.filter((p) => !removed.has(p.id));
  const refund = order
    .filter((p) => removed.has(p.id))
    .reduce((n, p) => n + p.principal, 0);
  const changed =
    removed.size > 0 ||
    !sameOrder(
      order.map((p) => p.id),
      queue.map((p) => p.id),
    );

  async function submit() {
    if (!offering) return;
    if (!changed) return onOpenChange(false);
    const res = await run(
      { action: "queue", offeringId: offering.id, keep: keep.map((p) => p.id) },
      "Дараалал хадгалагдлаа",
    );
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  }

  let rank = 0;
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={busy ? () => {} : onOpenChange}
      title="Дараалал засах"
      description={offering ? offeringLabel(offering) : undefined}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {order.length === 0 ? (
          <p className="text-muted-foreground text-sm">Дараалал хоосон.</p>
        ) : (
          <ol className="divide-border max-h-96 divide-y overflow-y-auto rounded-lg border">
            {order.map((p) => {
              const out = removed.has(p.id);
              const n = out ? null : ++rank;
              const name = names.get(p.participantId) ?? "—";
              return (
                <li
                  key={p.id}
                  className="flex items-center gap-2 py-1.5 pr-1.5 pl-3 text-sm"
                >
                  <span className="text-muted-foreground w-5 shrink-0 text-right tabular-nums">
                    {n ?? "—"}
                  </span>
                  <div className={cn("min-w-0 flex-1", out && "opacity-50")}>
                    <p
                      className={cn(
                        "truncate font-medium",
                        out && "line-through",
                      )}
                    >
                      {name}
                    </p>
                    <p className="text-muted-foreground truncate text-xs tabular-nums">
                      {out
                        ? `Гарна · ${formatPrice(p.principal)} balance-д буцна`
                        : payoutLabel(
                            p.principal,
                            profitOf(p.principal, p.profitBp),
                          )}
                    </p>
                  </div>
                  {!out && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={n === 1}
                      aria-label={`${name} — хамгийн урд`}
                      onClick={() => toFront(p.id)}
                    >
                      <ChevronsUp className="size-4" aria-hidden /> Урд
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={
                      out ? `${name} — буцаах` : `${name} — дараалаас гаргах`
                    }
                    onClick={() => toggleRemove(p.id)}
                  >
                    {out ? (
                      <>
                        <Undo2 className="size-4" aria-hidden /> Буцаах
                      </>
                    ) : (
                      <>
                        <X className="size-4" aria-hidden /> Гаргах
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ol>
        )}
        {refund > 0 && (
          <p className="text-muted-foreground text-xs">
            Гаргасан хүмүүсийн {formatPrice(refund)} balance-д нь буцна.
          </p>
        )}
        <DialogActions
          busy={busy}
          error={error}
          submitLabel="Хадгалах"
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </ResponsiveDialog>
  );
}
