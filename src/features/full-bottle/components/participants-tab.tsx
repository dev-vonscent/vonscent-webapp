"use client";

import * as React from "react";
import {
  ArrowDownToLine,
  ChartColumn,
  ChevronDown,
  MoreHorizontal,
  Pencil,
  Plus,
  Scale,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDate, formatPhone, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  LEDGER_KIND_LABEL,
  POSITION_STATUS_LABEL,
  offeringLabel,
} from "../lib/labels";
import { payoutLabel, profitOf } from "../lib/money";
import type { ParticipantStats } from "../lib/summary";
import type {
  FbLedgerEntry,
  FbOffering,
  FbParticipant,
  FbPosition,
} from "../types";
import type { MoneyKind } from "./money-dialog";

export interface ParticipantHandlers {
  onEdit: (p: FbParticipant) => void;
  onMoney: (p: FbParticipant, kind: MoneyKind) => void;
  onHistory: (p: FbParticipant) => void;
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="truncate text-sm tabular-nums">{children}</dd>
    </div>
  );
}

function ParticipantCard({
  participant: p,
  stats,
  positions,
  ledger,
  offerings,
  rankOf,
  handlers,
}: {
  participant: FbParticipant;
  stats: ParticipantStats | undefined;
  positions: FbPosition[];
  ledger: FbLedgerEntry[];
  offerings: Map<string, FbOffering>;
  rankOf: (pos: FbPosition) => number | null;
  handlers: ParticipantHandlers;
}) {
  const [open, setOpen] = React.useState(false);
  const panelId = React.useId();
  const offeringName = (id: string) => {
    const o = offerings.get(id);
    return o ? offeringLabel(o) : "—";
  };

  return (
    <Card className={cn(!p.isActive && "opacity-70")}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium">{p.name}</p>
            <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
              {!p.isActive && <Badge variant="outline">Идэвхгүй</Badge>}
              {p.phone && <span>{formatPhone(p.phone)}</span>}
              {p.note && <span className="truncate">{p.note}</span>}
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${p.name} — үйлдэл`}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => handlers.onHistory(p)}>
                <ChartColumn className="size-4" /> Ашиг, түүх
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => handlers.onMoney(p, "adjustment")}
              >
                <Scale className="size-4" /> Залруулга
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => handlers.onEdit(p)}>
                <Pencil className="size-4" /> Засах
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
          <Fact label="Үлдэгдэл">
            <span className="text-base font-semibold">
              {formatPrice(p.balance)}
            </span>
          </Fact>
          <Fact label="Дараалалд">
            {stats?.queued ?? 0} · {formatPrice(stats?.invested ?? 0)}
          </Fact>
          <Fact label="Нийт ашиг">{formatPrice(stats?.profit ?? 0)}</Fact>
          <Fact label="Татсан">{formatPrice(stats?.withdrawn ?? 0)}</Fact>
        </dl>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!p.isActive}
            onClick={() => handlers.onMoney(p, "deposit")}
          >
            <Plus className="size-4" /> Цэнэглэх
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={p.balance === 0}
            onClick={() => handlers.onMoney(p, "withdrawal")}
          >
            <ArrowDownToLine className="size-4" /> Татах
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
          >
            <ChevronDown
              className={cn("size-4", open && "rotate-180")}
              aria-hidden
            />
            Дэлгэрэнгүй
          </Button>
        </div>

        {open && (
          <div id={panelId} className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-muted-foreground text-xs font-medium">
                Оролцоо
              </p>
              {positions.length === 0 ? (
                <p className="text-muted-foreground text-sm">Оролцоо алга.</p>
              ) : (
                <ul className="divide-border divide-y rounded-lg border">
                  {positions.slice(0, 30).map((x) => {
                    const rank = rankOf(x);
                    return (
                      <li key={x.id} className="space-y-1 px-3 py-2 text-sm">
                        <div className="flex items-start gap-2">
                          <span className="min-w-0 flex-1">
                            {offeringName(x.offeringId)}
                          </span>
                          <Badge
                            variant={rank != null ? "default" : "secondary"}
                            className="whitespace-nowrap"
                          >
                            {rank != null
                              ? `${rank}-р байр · ${POSITION_STATUS_LABEL[x.status]}`
                              : POSITION_STATUS_LABEL[x.status]}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground text-xs tabular-nums">
                          {payoutLabel(
                            x.principal,
                            profitOf(x.principal, x.profitBp),
                          )}
                          {x.reinvested && " · дахин орсон"}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-muted-foreground text-xs font-medium">
                Цэнэглэсэн, татсан
              </p>
              {ledger.length === 0 ? (
                <p className="text-muted-foreground text-sm">Гүйлгээ алга.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {ledger.slice(0, 20).map((l) => {
                    return (
                      <li key={l.id} className="flex flex-wrap gap-x-3">
                        <span className="text-muted-foreground tabular-nums">
                          {formatDate(l.createdAt)}
                        </span>
                        <span>{LEDGER_KIND_LABEL[l.kind]}</span>
                        <span
                          className={cn(
                            "tabular-nums",
                            l.amount < 0 && "text-muted-foreground",
                          )}
                        >
                          {l.amount > 0 ? "+" : "−"}
                          {formatPrice(Math.abs(l.amount))}
                        </span>
                        {l.note && (
                          <span className="text-muted-foreground truncate">
                            {l.note}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Оролцогч бүр карт — үлдэгдэл, дараалалд байгаа мөнгө, ашиг, үйлдэл. */
export function ParticipantsTab({
  participants,
  stats,
  positions,
  ledger,
  offerings,
  queues,
  handlers,
}: {
  participants: FbParticipant[];
  stats: Map<string, ParticipantStats>;
  positions: FbPosition[];
  ledger: FbLedgerEntry[];
  offerings: FbOffering[];
  queues: Map<string, FbPosition[]>;
  handlers: ParticipantHandlers;
}) {
  const offeringById = React.useMemo(
    () => new Map(offerings.map((o) => [o.id, o])),
    [offerings],
  );
  const rankOf = (pos: FbPosition) => {
    const i = (queues.get(pos.offeringId) ?? []).findIndex(
      (x) => x.id === pos.id,
    );
    return i < 0 ? null : i + 1;
  };
  const [showInactive, setShowInactive] = React.useState(false);
  const inactive = participants.filter((p) => !p.isActive).length;
  const shown = participants.filter((p) => p.isActive || showInactive);

  return (
    <div className="space-y-3">
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {shown.map((p) => (
          <ParticipantCard
            key={p.id}
            participant={p}
            stats={stats.get(p.id)}
            positions={positions.filter((x) => x.participantId === p.id)}
            ledger={ledger.filter(
              (l) =>
                l.participantId === p.id &&
                (l.kind === "deposit" || l.kind === "withdrawal"),
            )}
            offerings={offeringById}
            rankOf={rankOf}
            handlers={handlers}
          />
        ))}
      </div>
      {inactive > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => setShowInactive((v) => !v)}
        >
          {showInactive ? "Идэвхгүйг нуух" : `Идэвхгүй ${inactive}`}
        </Button>
      )}
    </div>
  );
}
