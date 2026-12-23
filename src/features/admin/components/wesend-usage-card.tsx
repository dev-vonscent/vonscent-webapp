"use client";

import * as React from "react";
import { Popover } from "@base-ui/react/popover";
import {
  ChevronDown,
  History,
  Info,
  MessageSquareText,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatDate, formatNumber } from "@/lib/format";
import { WESEND_LOW_BALANCE } from "@/lib/constants";
import type { WeSendUsage } from "@/features/admin/wesend-usage";
import type { SmsUsageRow } from "@/features/admin/wesend-usage-lib";
import { ManualSmsDialog, type ManualSmsView } from "./manual-sms-dialog";

/** Төрөл бүр нэг өнгөний өөр өтгөрөлтэй — монохром theme-д ч ялгагдана. */
const KINDS = [
  { kind: "otp", label: "Нэвтрэх код", tone: "bg-foreground/85" },
  { kind: "coupon_expiry", label: "Купон сануулга", tone: "bg-foreground/50" },
  { kind: "manual", label: "WeSend самбар", tone: "bg-foreground/25" },
] as const;

/**
 * Зардлын задаргаа: нэг овоолсон зурвас (хувь), доор нь төрөл бүрийн SMS ба ₮.
 * Хураангуйд энэ сарын, дэлгэхэд бүх хугацааны мөрүүдээр.
 */
function UsageBreakdown({
  rows,
  label,
}: {
  rows: SmsUsageRow[];
  label: string;
}) {
  const total = sum(rows).credits;
  const items = KINDS.map((k) => {
    const row = rows.find((r) => r.kind === k.kind);
    return { ...k, messages: row?.messages ?? 0, credits: row?.credits ?? 0 };
  });
  return (
    <div className="space-y-3">
      <div
        role="img"
        aria-label={`${label}: ${items
          .map((i) => `${i.label} ${formatNumber(i.credits)}₮`)
          .join(", ")}`}
        className="bg-muted flex h-1.5 gap-0.5 overflow-hidden rounded-full"
      >
        {total > 0 &&
          items
            .filter((i) => i.credits > 0)
            .map((i) => (
              <div
                key={i.kind}
                className={cn("h-full", i.tone)}
                style={{ width: `${(i.credits / total) * 100}%` }}
              />
            ))}
      </div>
      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i.kind} className="flex items-center gap-2.5 text-sm">
            <span
              aria-hidden
              className={cn("size-2 shrink-0 rounded-full", i.tone)}
            />
            <span className="min-w-0 flex-1 truncate">{i.label}</span>
            <span className="text-muted-foreground text-xs tabular-nums">
              {formatNumber(i.messages)} SMS
            </span>
            <span
              className={cn(
                "w-20 shrink-0 text-right font-medium tabular-nums",
                i.credits === 0 && "text-muted-foreground",
              )}
            >
              {formatNumber(i.credits)}₮
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function sum(rows: SmsUsageRow[]) {
  return rows.reduce(
    (acc, r) => ({
      messages: acc.messages + r.messages,
      credits: acc.credits + r.credits,
    }),
    { messages: 0, credits: 0 },
  );
}

/** `2026-12-25` → `2026.12.25`. */
const dotted = (day: string) => day.replaceAll("-", ".");

/**
 * Самбарын WeSend карт (туг `sms_usage`, 0216/0217).
 *
 * Хураангуй: үлдэгдэл, энэ сарын зардал, «Зардал нэмэх». Дэлгэхэд бүх хугацааны
 * зардал төрлөөр. Ойр дуусах кредит, баярын ×2 үнэ гарчгийн (i)-д. Сайтын SMS
 * автоматаар бүртгэгдэнэ; WeSend-ийн самбараас илгээснийг (API-д харагддаггүй)
 * админ гараар нэмж, сүүлийн 10-аа засна — бүх зарлага нэг газар.
 */
export function WeSendUsageCard({ usage }: { usage: WeSendUsage }) {
  const { balance, holiday, month, allTime, manual } = usage;
  const [expanded, setExpanded] = React.useState(false);
  const [dialog, setDialog] = React.useState<ManualSmsView | null>(null);
  const panelId = React.useId();

  const low =
    balance != null &&
    !balance.unlimited &&
    balance.balance < WESEND_LOW_BALANCE;
  const monthTotal = sum(month);
  const allTotal = sum(allTime);
  const notice = balance?.next_expiry != null || holiday != null;

  return (
    <Card className={cn("overflow-hidden", low && "bg-destructive/5")}>
      <div className="flex items-center gap-2 px-5 pt-5">
        <MessageSquareText className="text-muted-foreground size-4 shrink-0" />
        <h2 className="font-medium whitespace-nowrap">SMS (WeSend)</h2>
        <Popover.Root>
          <Popover.Trigger
            aria-label="Кредитийн хугацаа, баярын үнэ"
            className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring relative -my-1 grid size-8 place-items-center rounded-full transition-colors outline-none focus-visible:ring-2"
          >
            <Info className="size-4" />
            {notice && (
              <span
                aria-hidden
                className="bg-warning ring-card absolute top-1.5 right-1.5 size-1.5 rounded-full ring-2"
              />
            )}
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner
              side="bottom"
              align="start"
              sideOffset={6}
              className="z-50"
            >
              <Popover.Popup className="bg-popover text-popover-foreground shadow-lift w-72 max-w-(--available-width) origin-(--transform-origin) rounded-xl p-4 text-sm transition-[opacity,scale] duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none">
                <ul className="space-y-3">
                  {balance?.next_expiry && (
                    <li>
                      <p className="font-medium tabular-nums">
                        {formatNumber(balance.next_expiry.credits)} кредит
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {formatDate(balance.next_expiry.expires_at)}-нд хүчингүй
                        болно.
                      </p>
                    </li>
                  )}
                  {holiday && (
                    <li>
                      <p className="font-medium">
                        {holiday.name}: SMS-ийн үнэ ×{holiday.rate_multiplier}
                      </p>
                      <p className="text-muted-foreground text-xs tabular-nums">
                        {dotted(holiday.starts_on)}–{dotted(holiday.ends_on)}
                      </p>
                    </li>
                  )}
                  {!notice && (
                    <li className="text-muted-foreground">
                      Ойрын 30 хоногт дуусах кредит, баярын үнэ алга.
                    </li>
                  )}
                  <li className="text-muted-foreground bg-muted/50 -mx-4 -mb-4 rounded-b-xl px-4 py-2.5 text-xs">
                    Нэг SMS 80 кредит, баярын үеэр ×2.
                  </li>
                </ul>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => setDialog({ view: "form", fromList: false })}
        >
          <Plus />
          <span className="sm:hidden">Нэмэх</span>
          <span className="hidden sm:inline">Зардал нэмэх</span>
        </Button>
      </div>

      <dl className="grid grid-cols-2 gap-4 px-5 pt-5 pb-4">
        <div>
          <dt className="text-muted-foreground text-xs">Үлдэгдэл</dt>
          <dd
            className={cn(
              "mt-1 font-serif text-2xl font-semibold tabular-nums",
              low && "text-destructive",
            )}
          >
            {balance == null
              ? "—"
              : balance.unlimited
                ? "Хязгааргүй"
                : `${formatNumber(balance.balance)}₮`}
          </dd>
          <dd className="text-muted-foreground text-xs">
            {balance == null ? "Уншиж чадсангүй" : "кредит · 1 кредит = 1₮"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Энэ сарын зардал</dt>
          <dd className="mt-1 font-serif text-2xl font-semibold tabular-nums">
            {formatNumber(monthTotal.credits)}₮
          </dd>
          <dd className="text-muted-foreground text-xs tabular-nums">
            {formatNumber(monthTotal.messages)} SMS
          </dd>
        </div>
      </dl>

      <div className="px-5 pb-4">
        <UsageBreakdown rows={month} label="Энэ сарын зардал" />
      </div>

      {low && (
        <p className="text-destructive px-5 pb-4 text-sm font-medium">
          Кредит багасаж байна. Дуусвал нэвтрэх код, сануулга зогсоно.
        </p>
      )}

      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((v) => !v)}
        className="text-muted-foreground hover:text-foreground hover:bg-muted/40 focus-visible:bg-muted/40 flex w-full items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors outline-none"
      >
        {expanded ? "Хураах" : "Бүх хугацааны зардал"}
        <ChevronDown
          className={cn(
            "size-3.5 transition-transform duration-200 motion-reduce:transition-none",
            expanded && "rotate-180",
          )}
        />
      </button>

      <div
        id={panelId}
        inert={!expanded}
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="bg-muted/30 space-y-4 px-5 py-4">
            <p className="text-sm font-medium">Бүх хугацаа</p>
            <UsageBreakdown rows={allTime} label="Бүх хугацааны зардал" />
            <div className="flex items-end gap-3 pt-1">
              <div className="flex-1">
                <p className="text-sm font-medium">Нийт</p>
                <p className="text-muted-foreground text-xs tabular-nums">
                  {formatNumber(allTotal.messages)} SMS
                </p>
              </div>
              <span className="font-serif text-lg font-semibold tabular-nums">
                {formatNumber(allTotal.credits)}₮
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => setDialog({ view: "list" })}
            >
              <History /> Гараар нэмсэн түүх
              {manual.length > 0 && (
                <span className="text-muted-foreground tabular-nums">
                  · {manual.length}
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>

      <ManualSmsDialog
        state={dialog}
        onStateChange={setDialog}
        entries={manual}
      />
    </Card>
  );
}
