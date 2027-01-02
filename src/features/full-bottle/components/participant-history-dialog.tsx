"use client";

import * as React from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AXIS_TICK,
  ChartTable,
  TOOLTIP_STYLE,
} from "@/features/admin/components/report-charts";
import { formatDateTime, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LEDGER_KIND_LABEL, offeringLabel } from "../lib/labels";
import {
  monthlyProfit,
  profitByOffering,
  type ParticipantStats,
} from "../lib/summary";
import type {
  FbLedgerEntry,
  FbOffering,
  FbParticipant,
  FbPosition,
  FbSale,
} from "../types";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-3">
        <p className="text-muted-foreground text-xs">{label}</p>
        <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="text-muted-foreground text-sm">{children}</p>
);

const signed = (n: number) => `${n > 0 ? "+" : "−"}${formatPrice(Math.abs(n))}`;

function ProfitChart({
  months,
}: {
  months: { key: string; profit: number }[];
}) {
  const data = months.map((m) => ({
    label: String(Number(m.key.slice(5))),
    period: m.key.replace("-", "."),
    profit: m.profit,
  }));
  return (
    <div className="h-36 w-full">
      <ChartTable
        caption="Сүүлийн 12 сарын ашиг"
        columns={["Сар", "Ашиг (₮)"]}
        rows={data.map((d) => [d.period, d.profit])}
      />
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: 0, right: 0, top: 4, bottom: 0 }}>
          <XAxis
            dataKey="label"
            tick={{ ...AXIS_TICK, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "var(--muted)" }}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            contentStyle={TOOLTIP_STYLE}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.period ?? ""}
            formatter={(value) => [formatPrice(Number(value ?? 0)), "Ашиг"]}
          />
          <Bar
            dataKey="profit"
            fill="var(--chart-1)"
            radius={[3, 3, 0, 0]}
            maxBarSize={22}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Оролцогчийн бүх түүх: нийт цэнэглэсэн / ашиг / татсан, сар бүрийн ашгийн
 * график, аль уснаас хэдэн ашиг хэзээ авсан, цэнэглэлт, татан авалт, бүх
 * гүйлгээ (үлдэгдэлтэй нь).
 */
export function ParticipantHistoryDialog({
  open,
  onOpenChange,
  participant: p,
  stats,
  offerings,
  positions,
  sales,
  ledger,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participant: FbParticipant | null;
  stats: ParticipantStats | undefined;
  offerings: FbOffering[];
  positions: FbPosition[];
  sales: FbSale[];
  ledger: FbLedgerEntry[];
}) {
  const offeringById = new Map(offerings.map((o) => [o.id, o]));
  const name = (id: string | undefined) => {
    const o = id ? offeringById.get(id) : undefined;
    return o ? offeringLabel(o) : "—";
  };
  const positionOffering = new Map(positions.map((x) => [x.id, x.offeringId]));

  const id = p?.id ?? "";
  const mine = ledger.filter((l) => l.participantId === id);
  const money = mine.filter(
    (l) => l.kind === "deposit" || l.kind === "withdrawal",
  );
  const mySales = sales.filter((s) => s.participantId === id);
  const byOffering = profitByOffering(sales, id);
  const months = monthlyProfit(ledger, id);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={p ? `${p.name} — ашиг, түүх` : "Ашиг, түүх"}
      className="sm:max-w-3xl"
    >
      {p && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Үлдэгдэл" value={formatPrice(p.balance)} />
            <Stat
              label="Нийт цэнэглэсэн"
              value={formatPrice(stats?.deposited ?? 0)}
            />
            <Stat label="Нийт ашиг" value={formatPrice(stats?.profit ?? 0)} />
            <Stat
              label="Нийт татсан"
              value={formatPrice(stats?.withdrawn ?? 0)}
            />
          </div>
          <p className="text-muted-foreground -mt-4 text-xs tabular-nums">
            Дараалалд {stats?.queued ?? 0} ширхэг ·{" "}
            {formatPrice(stats?.invested ?? 0)}
          </p>

          <Section title="Сар бүрийн ашиг">
            <ProfitChart months={months} />
          </Section>

          <Section title="Аль уснаас хэдэн ашиг">
            {byOffering.length === 0 ? (
              <Empty>Зарагдсан бараа алга.</Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Бараа</TableHead>
                    <TableHead className="text-right">Ширхэг</TableHead>
                    <TableHead className="text-right">Оруулсан</TableHead>
                    <TableHead className="text-right">Ашиг</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byOffering.map((r) => (
                    <TableRow key={r.offeringId}>
                      <TableCell>{name(r.offeringId)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.units}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(r.principal)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatPrice(r.profit)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>

          <Section title="Ашиг авсан түүх">
            {mySales.length === 0 ? (
              <Empty>Ашиг аваагүй байна.</Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Огноо</TableHead>
                    <TableHead>Бараа</TableHead>
                    <TableHead className="text-right">Оруулсан</TableHead>
                    <TableHead className="text-right">Ашиг</TableHead>
                    <TableHead>Захиалга</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mySales.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="text-xs whitespace-nowrap tabular-nums">
                        {formatDateTime(s.soldAt)}
                      </TableCell>
                      <TableCell>{name(s.offeringId)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(s.principal)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        +{formatPrice(s.profit)}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {s.orderNo ?? "Гараар"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>

          <Section title="Цэнэглэсэн, татсан">
            {money.length === 0 ? (
              <Empty>Гүйлгээ алга.</Empty>
            ) : (
              <Table>
                <TableBody>
                  {money.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs whitespace-nowrap tabular-nums">
                        {formatDateTime(l.createdAt)}
                      </TableCell>
                      <TableCell>{LEDGER_KIND_LABEL[l.kind]}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {l.note ?? ""}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right whitespace-nowrap tabular-nums",
                          l.amount < 0 && "text-muted-foreground",
                        )}
                      >
                        {signed(l.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>

          <Section title="Бүх гүйлгээ">
            {mine.length === 0 ? (
              <Empty>Гүйлгээ алга.</Empty>
            ) : (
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
                  {mine.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs whitespace-nowrap tabular-nums">
                        {formatDateTime(l.createdAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {LEDGER_KIND_LABEL[l.kind]}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {l.positionId
                          ? name(positionOffering.get(l.positionId))
                          : (l.note ?? "")}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right whitespace-nowrap tabular-nums",
                          l.amount < 0 && "text-muted-foreground",
                        )}
                      >
                        {signed(l.amount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(l.balanceAfter)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>
        </div>
      )}
    </ResponsiveDialog>
  );
}
