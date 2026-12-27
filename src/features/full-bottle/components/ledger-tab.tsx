"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedTabs } from "@/components/shared/segmented-tabs";
import { formatDateTime, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LEDGER_GROUPS, LEDGER_KIND_LABEL, type LedgerGroup } from "../lib/labels";
import type { FbLedgerEntry, FbOffering, FbParticipant, FbPosition } from "../types";

const ALL = "all";

/**
 * Бүх гүйлгээ (сүүлийн 500) — оролцогч, төрлөөр шүүнэ. Мөр бүр гүйлгээний
 * дараах үлдэгдэлтэй тул оролцогчийн balance хэрхэн бүрдсэнийг мөрдөж болно.
 */
export function LedgerTab({
  ledger,
  participants,
  positions,
  offerings,
}: {
  ledger: FbLedgerEntry[];
  participants: FbParticipant[];
  positions: FbPosition[];
  offerings: FbOffering[];
}) {
  const [who, setWho] = React.useState<string>(ALL);
  const [group, setGroup] = React.useState<LedgerGroup | typeof ALL>(ALL);
  const names = new Map(participants.map((p) => [p.id, p.name]));
  const offeringOf = new Map(positions.map((p) => [p.id, p.offeringId]));
  const offeringName = new Map(offerings.map((o) => [o.id, `${o.name} ${o.sizeMl}ml`]));
  const kinds =
    group === ALL
      ? null
      : (LEDGER_GROUPS.find((g) => g.value === group)!.kinds as readonly string[]);
  const rows = ledger.filter(
    (l) => (who === ALL || l.participantId === who) && (!kinds || kinds.includes(l.kind)),
  );

  const detail = (l: FbLedgerEntry) => {
    const o = l.positionId ? offeringOf.get(l.positionId) : null;
    return [o ? offeringName.get(o) : null, l.note].filter(Boolean).join(" · ");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedTabs
          label="Гүйлгээний төрөл"
          className="w-full sm:w-auto"
          tabs={[
            { value: ALL, label: "Бүгд" },
            ...LEDGER_GROUPS.map((g) => ({ value: g.value, label: g.label })),
          ]}
          value={group}
          onChange={setGroup}
        />
        <div className="ml-auto w-full sm:w-56">
          <Select value={who} onValueChange={setWho}>
            <SelectTrigger aria-label="Оролцогч">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Бүх оролцогч</SelectItem>
              {participants.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState surface="card" title="Гүйлгээ алга." />
      ) : (
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Огноо</TableHead>
                <TableHead>Оролцогч</TableHead>
                <TableHead>Төрөл</TableHead>
                <TableHead className="text-right">Дүн</TableHead>
                <TableHead className="text-right">Үлдэгдэл</TableHead>
                <TableHead>Дэлгэрэнгүй</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="text-xs whitespace-nowrap tabular-nums">
                    {formatDateTime(l.createdAt)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {names.get(l.participantId) ?? "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{LEDGER_KIND_LABEL[l.kind]}</TableCell>
                  <TableCell
                    className={cn(
                      "text-right whitespace-nowrap tabular-nums",
                      l.amount < 0 && "text-muted-foreground",
                    )}
                  >
                    {l.amount > 0 ? "+" : "−"}
                    {formatPrice(Math.abs(l.amount))}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    {formatPrice(l.balanceAfter)}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-64 truncate text-sm">
                    {detail(l) || "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
