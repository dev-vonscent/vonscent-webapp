"use client";

import { ArrowDownLeft, ArrowUpRight, Lock } from "lucide-react";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useVPointHistory, type VPointHistoryEntry } from "../use-v-point";

/** Ledger reasons the RPCs write, in the customer's words. */
const REASON_LABEL: Record<string, string> = {
  earn: "Захиалгаас цугларсан",
  redeem: "Захиалгад ашигласан",
  cancel_reverse: "Захиалга цуцлагдсан",
  cancel_pending: "Цуцлагдсан захиалгын оноо",
  review: "Сэтгэгдлийн урамшуулал",
  profile: "Мэдээлэл бөглөсний урамшуулал",
  gift_card: "Бэлгийн карт",
  spin: "Хүрднээс хожсон",
  spin_cost: "Хүрд эргүүлсэн",
};

/** Шошго — бэлгийн карт худалдан авснаас цугларсныг тусад нь нэрлэнэ. */
export function historyLabel(e: VPointHistoryEntry): string | undefined {
  if (e.reason === "earn" && e.order?.order_type === "gift_card") {
    return "Бэлгийн карт худалдан авсны урамшуулал";
  }
  return REASON_LABEL[e.reason];
}

/**
 * Онооны хөдөлгөөн. Ихэнх хэрэглэгч үлдэгдлээ л хардаг тул хуудсанд байнга
 * задлахгүй — «Түүх харах» товчоор sheet/dialog-д нээгдэнэ.
 */
export function VPointHistoryDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: entries, isPending } = useVPointHistory(open);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Онооны түүх"
      className="sm:max-w-md"
    >
      {isPending ? (
        <div className="space-y-2" role="status" aria-label="Ачаалж байна">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : !entries || entries.length === 0 ? (
        <EmptyState
          surface="muted"
          size="sm"
          title="Онооны хөдөлгөөн одоогоор алга"
          description="Захиалга төлөгдөх бүрд оноо энд бүртгэгдэнэ."
        />
      ) : (
        <ul className="divide-border divide-y">
          {entries.map((e) => {
            const earned = e.delta >= 0;
            const locked = e.reason === "earn" && !e.released;
            return (
              <li key={e.id} className="flex items-center gap-3 py-3">
                <span className="bg-secondary flex size-9 shrink-0 items-center justify-center rounded-full">
                  {earned ? (
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  ) : (
                    <ArrowDownLeft className="size-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {historyLabel(e) ??
                      (earned ? "Оноо хуримтлуулсан" : "Оноо ашигласан")}
                  </p>
                  <p className="text-muted-foreground flex items-center gap-1 text-xs tabular-nums">
                    {formatDate(e.created_at)}
                    {locked && (
                      <>
                        <span aria-hidden="true">·</span>
                        <Lock className="size-3" aria-hidden="true" />
                        түгжээтэй
                      </>
                    )}
                  </p>
                </div>
                <span
                  className={cn(
                    "ml-auto shrink-0 text-sm font-semibold tabular-nums",
                    earned ? "text-success" : "text-foreground",
                  )}
                >
                  {earned ? "+" : "−"}
                  {formatNumber(Math.abs(e.delta))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </ResponsiveDialog>
  );
}
