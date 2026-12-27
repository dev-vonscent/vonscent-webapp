"use client";

import * as React from "react";
import { RefreshCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingButton } from "@/components/shared/loading-button";
import { formatDateTime, formatPrice } from "@/lib/format";
import type { Overview } from "../lib/summary";
import type { FbOffering, FbParticipant, FbSale } from "../types";
import { useFbAction } from "./use-fb-action";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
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

/**
 * Тойм: оролцогчдод өгөх ёстой мөнгө, дараалалд түгжигдсэн мөнгө, энэ сарын
 * борлуулалт, сүүлийн борлуулалт. «Захиалгатай тулгах» нь trigger алдаагаар
 * алгассан төлөгдсөн захиалгыг нөхнө (давхардахгүй).
 */
export function OverviewTab({
  stats,
  sales,
  offerings,
  participants,
}: {
  stats: Overview;
  sales: FbSale[];
  offerings: FbOffering[];
  participants: FbParticipant[];
}) {
  const { run, busy } = useFbAction();
  const names = new Map(participants.map((p) => [p.id, p.name]));
  const offeringName = new Map(offerings.map((o) => [o.id, `${o.name} ${o.sizeMl}ml`]));
  const linked = offerings.some((o) => o.extraVariantId);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Оролцогчдын үлдэгдэл"
          value={formatPrice(stats.balances)}
          hint="Оролцогчдод өгөх ёстой"
        />
        <Stat
          label="Дараалалд"
          value={formatPrice(stats.queuedMoney)}
          hint={`${stats.queuedUnits} ширхэг`}
        />
        <Stat
          label="Энэ сар зарагдсан"
          value={`${stats.monthUnits} ширхэг`}
          hint={
            stats.monthUnmatched > 0
              ? `+${stats.monthUnmatched} оролцогчгүй`
              : `Олгосон ашиг ${formatPrice(stats.monthProfit)}`
          }
        />
        <Stat label="Нийт олгосон ашиг" value={formatPrice(stats.totalProfit)} />
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Сүүлийн борлуулалт</h2>
          {linked && (
            <LoadingButton
              size="sm"
              variant="secondary"
              loading={busy}
              onClick={() => void run({ action: "sync" }, "Захиалгатай тулгалаа")}
            >
              <RefreshCw className="size-4" /> Захиалгатай тулгах
            </LoadingButton>
          )}
        </div>
        {sales.length === 0 ? (
          <EmptyState
            surface="card"
            title="Борлуулалт алга."
            description="Сайттай холбосон бараа захиалга төлөгдөхөд энд автоматаар гарна."
          />
        ) : (
          <Card className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Огноо</TableHead>
                  <TableHead>Бараа</TableHead>
                  <TableHead>Оролцогч</TableHead>
                  <TableHead className="text-right">Үндсэн</TableHead>
                  <TableHead className="text-right">Ашиг</TableHead>
                  <TableHead>Эх сурвалж</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.slice(0, 30).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="text-xs whitespace-nowrap tabular-nums">
                      {formatDateTime(s.soldAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {offeringName.get(s.offeringId) ?? "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {s.participantId ? (
                        <>
                          {names.get(s.participantId) ?? "—"}
                          {s.reinvested && (
                            <span className="text-muted-foreground ml-1.5 text-xs">
                              дахин орсон
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Дараалал хоосон</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {s.participantId ? formatPrice(s.principal) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {s.participantId ? formatPrice(s.profit) : "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                      {s.orderNo ?? "Гараар"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </div>
  );
}
