"use client";

import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  REPORT_DATE_PRESETS,
  ubIso,
  ubIsoEnd,
  ubToday,
} from "@/features/admin/lib/date-range";
import { formatDateTime, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LEDGER_KIND_LABEL, offeringLabel } from "../lib/labels";
import {
  offeringSales,
  participantPeriod,
  type OverviewFilter,
} from "../lib/summary";
import { QueueFlow } from "./queue-flow";
import type {
  FbLedgerEntry,
  FbOffering,
  FbParticipant,
  FbPosition,
  FbSale,
} from "../types";

const ALL = "all";

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-muted-foreground text-xs">{label}</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
        {hint && <p className="text-muted-foreground mt-0.5 text-xs">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-medium">{title}</h2>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Тойм: хэнд хэдэн төгрөгийн үлдэгдэл байгаа, юу болсон (цэнэглэлт, ашиг,
 * татсан), аль бараанд хэн орж хүлээж байгаа, аль бараа их зарагдаж байна.
 * Хугацаа, оролцогчоор шүүнэ. Үлдэгдэл, дараалал нь одоогийн төлөв —
 * хугацааны шүүлтүүр гүйлгээ, борлуулалтад л хамаарна.
 */
export function OverviewTab({
  participants,
  offerings,
  queues,
  positions,
  sales,
  ledger,
}: {
  participants: FbParticipant[];
  offerings: FbOffering[];
  queues: Map<string, FbPosition[]>;
  /** Бүх (дууссан ч) оролцоо — гүйлгээний мөрийг бараатай холбоход. */
  positions: FbPosition[];
  sales: FbSale[];
  ledger: FbLedgerEntry[];
}) {
  const [period, setPeriod] = React.useState(ALL);
  const [who, setWho] = React.useState(ALL);

  const filter = React.useMemo<OverviewFilter>(() => {
    const range = REPORT_DATE_PRESETS.find((p) => p.id === period)?.range(
      ubToday(),
    );
    return {
      from: ubIso(range?.from),
      to: ubIsoEnd(range?.to),
      participantId: who === ALL ? undefined : who,
    };
  }, [period, who]);

  const names = new Map(participants.map((p) => [p.id, p.name]));
  const offeringById = new Map(offerings.map((o) => [o.id, o]));
  const shownParticipants = participants.filter((p) =>
    filter.participantId ? p.id === filter.participantId : p.isActive,
  );
  const periodByParticipant = participantPeriod(ledger, filter);
  const bestSellers = offeringSales(sales, filter);

  // Дараалал — одоогийн төлөв, сонгосон оролцогчийнх л.
  const queued = [...queues.entries()]
    .map(([offeringId, list]) => ({
      offeringId,
      list: filter.participantId
        ? list.filter((p) => p.participantId === filter.participantId)
        : list,
    }))
    .filter((q) => q.list.length > 0)
    .sort((a, b) => b.list.length - a.list.length);
  const queuedUnits = queued.reduce((n, q) => n + q.list.length, 0);
  const queuedMoney = queued.reduce(
    (n, q) => n + q.list.reduce((m, p) => m + p.principal, 0),
    0,
  );
  const balance = shownParticipants.reduce((n, p) => n + p.balance, 0);
  const selected = filter.participantId
    ? participants.find((p) => p.id === filter.participantId)
    : null;
  const activity = selected
    ? ledger.filter(
        (l) =>
          l.participantId === selected.id &&
          (!filter.from || l.createdAt >= filter.from) &&
          (!filter.to || l.createdAt < filter.to),
      )
    : [];
  const positionOffering = new Map(positions.map((p) => [p.id, p.offeringId]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-44" aria-label="Хугацаа">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REPORT_DATE_PRESETS.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={who} onValueChange={setWho}>
          <SelectTrigger className="w-52" aria-label="Оролцогч">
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

      <div className="grid grid-cols-2 gap-3">
        <Stat
          label="Үлдэгдэл"
          value={formatPrice(balance)}
          hint={
            selected
              ? `${selected.name}-ийн balance`
              : "Бүх оролцогчийн balance-ийн нийлбэр"
          }
        />
        <Stat
          label="Дараалалд"
          value={`${queuedUnits} ширхэг`}
          hint={`${queued.length} бараа · ${formatPrice(queuedMoney)}`}
        />
      </div>

      <Section
        title="Дараалал"
        hint="Аль бараанд хэн хэдэн ширхэгээр орж хүлээж байна."
      >
        {queued.length === 0 ? (
          <EmptyState surface="card" title="Дараалал хоосон." />
        ) : (
          <Card>
            <CardContent className="divide-border divide-y p-0">
              {queued.map(({ offeringId, list }) => {
                const o = offeringById.get(offeringId);
                return (
                  <div key={offeringId} className="space-y-1.5 px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 truncate text-sm font-medium">
                        {o ? offeringLabel(o) : "—"}
                      </p>
                      <p className="text-muted-foreground shrink-0 text-xs tabular-nums">
                        {list.length} ширхэг
                      </p>
                    </div>
                    <QueueFlow
                      queue={queues.get(offeringId) ?? list}
                      names={names}
                      focusId={filter.participantId}
                    />
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </Section>

      <Section
        title="Оролцогчид"
        hint="Үлдэгдэл, дараалал нь одоогийнх; цэнэглэсэн, ашиг, татсан нь сонгосон хугацаанд."
      >
        {shownParticipants.length === 0 ? (
          <EmptyState surface="card" title="Оролцогч алга." />
        ) : (
          <Card className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Оролцогч</TableHead>
                  <TableHead className="text-right">Үлдэгдэл</TableHead>
                  <TableHead className="text-right">Дараалалд</TableHead>
                  <TableHead className="text-right">Цэнэглэсэн</TableHead>
                  <TableHead className="text-right">Ашиг</TableHead>
                  <TableHead className="text-right">Татсан</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shownParticipants.map((p) => {
                  const r = periodByParticipant.get(p.id);
                  const mine = queued.flatMap((q) =>
                    q.list.filter((x) => x.participantId === p.id),
                  );
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {p.name}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatPrice(p.balance)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {mine.length} ·{" "}
                        {formatPrice(mine.reduce((n, x) => n + x.principal, 0))}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(r?.deposited ?? 0)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(r?.profit ?? 0)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(r?.withdrawn ?? 0)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </Section>

      {selected && (
        <Section title={`${selected.name} — гүйлгээ`}>
          {activity.length === 0 ? (
            <EmptyState surface="card" title="Энэ хугацаанд гүйлгээ алга." />
          ) : (
            <Card className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Огноо</TableHead>
                    <TableHead>Төрөл</TableHead>
                    <TableHead>Бараа / тэмдэглэл</TableHead>
                    <TableHead className="text-right">Дүн</TableHead>
                    <TableHead className="text-right">Үлдэгдэл</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activity.map((l) => {
                    const oid = l.positionId
                      ? positionOffering.get(l.positionId)
                      : undefined;
                    const o = oid ? offeringById.get(oid) : undefined;
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="text-xs whitespace-nowrap tabular-nums">
                          {formatDateTime(l.createdAt)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {LEDGER_KIND_LABEL[l.kind]}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {o ? offeringLabel(o) : (l.note ?? "")}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right whitespace-nowrap tabular-nums",
                            l.amount < 0 && "text-muted-foreground",
                          )}
                        >
                          {l.amount > 0 ? "+" : "−"}
                          {formatPrice(Math.abs(l.amount))}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatPrice(l.balanceAfter)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </Section>
      )}

      <Section
        title="Барааны борлуулалт"
        hint="Сонгосон хугацаанд аль бараа хэдэн ширхэг зарагдсан — ихээс бага руу."
      >
        {bestSellers.length === 0 ? (
          <EmptyState surface="card" title="Энэ хугацаанд борлуулалт алга." />
        ) : (
          <Card className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Бараа</TableHead>
                  <TableHead className="text-right">Зарагдсан</TableHead>
                  <TableHead className="text-right">Борлуулалт</TableHead>
                  <TableHead className="text-right">Олгосон ашиг</TableHead>
                  <TableHead className="text-right">Дараалалд</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bestSellers.map((r) => {
                  const o = offeringById.get(r.offeringId);
                  return (
                    <TableRow key={r.offeringId}>
                      <TableCell className="whitespace-nowrap">
                        {o ? offeringLabel(o) : "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {r.units} ширхэг
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(r.revenue)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(r.profit)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {queues.get(r.offeringId)?.length ?? 0}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </Section>
    </div>
  );
}
