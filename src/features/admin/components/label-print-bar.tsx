"use client";

import Link from "next/link";
import { PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLabelPrinter } from "@/features/admin/hooks/use-label-printer";
import {
  LabelPaperNote,
  LabelPrintButton,
  PrintResumeNotice,
  PrinterConnectButton,
  PrinterUnsupported,
} from "@/features/admin/components/label-print-controls";
import type { OrderRow } from "@/db/types";

/**
 * Захиалгын жагсаалтын дээрх шошго хэвлэх мөр (0202, `label_print`):
 * хэвлэгч холбох, сонгосон захиалгуудын «Хаяг хэвлэх» (45×60, логотой) ба
 * «Усны шошго» (40×15 хос цаас). Хоёр өөр цаас тул тусдаа товч. Хаягийн
 * шошго бүгд хэвлэгдвэл сонголт цэвэрлэгдэнэ.
 */
export function LabelPrintBar({
  orders,
  printableCount,
  onSelectAll,
  onClear,
}: {
  orders: OrderRow[];
  printableCount: number;
  onSelectAll: () => void;
  onClear: () => void;
}) {
  const p = useLabelPrinter({
    onPrinted: (kind) => {
      if (kind === "address") onClear();
    },
  });

  if (!p.supported) {
    return (
      <div className="bg-card rounded-2xl px-3 py-2.5 md:px-4">
        <PrinterUnsupported />
      </div>
    );
  }

  const selectedCount = orders.length;
  const allSelected = selectedCount > 0 && selectedCount === printableCount;
  return (
    <div className="bg-card space-y-2 rounded-2xl px-3 py-2.5 md:px-4">
      {/* Нэг мөр: хэвлэгч · сонголтын төлөв · хэвлэх товчнууд. Өмнө нь
          «Баталгаажсан бүгдийг сонгох (1)» нь гарчиг шиг харагдаж, хоёр
          хэвлэх товч хоосон «(0)»-тэй, цаасны тайлбар ба гараар хэвлэх
          холбоос өөр өөр буланд байв. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <PrinterConnectButton p={p} />
        <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-2 text-sm">
          {selectedCount > 0 ? (
            <>
              <span className="font-medium tabular-nums">
                {selectedCount} захиалга сонгосон
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-foreground h-8 px-2 underline underline-offset-4"
                onClick={allSelected ? onClear : onSelectAll}
                disabled={p.busy !== null}
              >
                {allSelected
                  ? "Сонголт цуцлах"
                  : `Бүгдийг сонгох (${printableCount})`}
              </Button>
            </>
          ) : (
            <>
              <span className="text-muted-foreground">
                Шошго хэвлэх захиалгаа сонгоно уу
              </span>
              {printableCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-foreground h-8 px-2 underline underline-offset-4"
                  onClick={onSelectAll}
                  disabled={p.busy !== null}
                >
                  Бүгдийг сонгох ({printableCount})
                </Button>
              )}
            </>
          )}
        </div>
        <div className="flex gap-2">
          {(["perfume", "address"] as const).map((kind) => (
            <LabelPrintButton
              key={kind}
              p={p}
              kind={kind}
              count={selectedCount > 0 ? selectedCount : undefined}
              disabled={selectedCount === 0}
              onPrint={() => void p.print(kind, orders)}
            />
          ))}
        </div>
      </div>
      <PrintResumeNotice p={p} />
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
        <LabelPaperNote />
        {/* Вэбээс бус (FB, IG, утас) захиалгын шошго — гараар оруулна. */}
        <Button
          asChild
          variant="link"
          size="sm"
          className="text-muted-foreground hover:text-foreground h-auto p-0 text-xs"
        >
          <Link href="/admin/orders/labels">
            <PencilLine className="size-3.5" aria-hidden />
            Гараар шошго хэвлэх
          </Link>
        </Button>
      </div>
    </div>
  );
}
