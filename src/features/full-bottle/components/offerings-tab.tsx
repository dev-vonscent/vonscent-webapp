"use client";

import * as React from "react";
import {
  ChevronDown,
  Link2,
  MoreHorizontal,
  Pencil,
  ReceiptText,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { POSITION_STATUS_LABEL } from "../lib/labels";
import { bpToPercent, leadDaysLabel, profitOf } from "../lib/money";
import { holdings } from "../lib/summary";
import type {
  FbOffering,
  FbParticipant,
  FbPosition,
  FbPriceChange,
  FbSale,
  FbSealedVariant,
} from "../types";
import { useFbAction } from "./use-fb-action";

export interface OfferingHandlers {
  onEdit: (o: FbOffering) => void;
  onJoin: (o: FbOffering) => void;
  onSale: (o: FbOffering) => void;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="truncate text-sm tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * Дараалал: эхнийх нь дараагийн зарагдахад авна. Сонгоод «Захиалсан»
 * (нийлүүлэгчээс), «Хүлээлтэд буцаах», «Цуцлах» (зөвхөн захиалаагүй — мөнгө
 * оролцогчийн үлдэгдэлд буцна).
 */
function QueuePanel({
  queue,
  names,
}: {
  queue: FbPosition[];
  names: Map<string, string>;
}) {
  const { run, busy } = useFbAction();
  const [confirm, confirmDialog] = useConfirm();
  const [selected, setSelected] = React.useState<Set<string>>(new Set());

  // Сервер шинэ өгөгдөл буцаахад байхгүй болсон мөрийг сонголтоос хасна.
  React.useEffect(() => {
    setSelected((s) => new Set([...s].filter((id) => queue.some((p) => p.id === id))));
  }, [queue]);

  const picked = queue.filter((p) => selected.has(p.id));
  const canOrder = picked.some((p) => p.status === "waiting");
  const canUnorder = picked.some((p) => p.status === "ordered");
  const cancellable = picked.filter((p) => p.status === "waiting");

  function toggle(id: string, on: boolean) {
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function update(op: "ordered" | "waiting" | "cancel") {
    if (op === "cancel") {
      const refund = cancellable.reduce((n, p) => n + p.principal, 0);
      const ok = await confirm({
        title: `${cancellable.length} оролцоог цуцлах уу?`,
        description: `${formatPrice(refund)} оролцогчдын үлдэгдэлд буцна. Дарааллын байраа алдана.`,
        confirmLabel: "Цуцлах",
        destructive: true,
      });
      if (!ok) return;
    }
    const res = await run(
      { action: "positions", ids: picked.map((p) => p.id), op },
      op === "ordered"
        ? "Захиалсан гэж тэмдэглэлээ"
        : op === "waiting"
          ? "Хүлээлтэд буцаалаа"
          : "Цуцаллаа",
    );
    if (res.ok) setSelected(new Set());
  }

  if (queue.length === 0) {
    return <p className="text-muted-foreground text-sm">Дараалал хоосон.</p>;
  }

  return (
    <div className="space-y-3">
      {confirmDialog}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || !canOrder}
          onClick={() => void update("ordered")}
        >
          Захиалсан
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || !canUnorder}
          onClick={() => void update("waiting")}
        >
          Хүлээлтэд буцаах
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          disabled={busy || cancellable.length === 0}
          onClick={() => void update("cancel")}
        >
          Цуцлах
        </Button>
        <span className="text-muted-foreground ml-auto text-xs">
          {picked.length > 0 ? `${picked.length} сонгосон` : "Мөр сонгоно уу"}
        </span>
      </div>
      <ol className="divide-border divide-y rounded-lg border">
        {queue.map((p, i) => (
          <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
            <Checkbox
              checked={selected.has(p.id)}
              onCheckedChange={(v) => toggle(p.id, v === true)}
              aria-label={`${i + 1}. ${names.get(p.participantId) ?? ""} сонгох`}
            />
            <span className="text-muted-foreground w-5 shrink-0 text-right tabular-nums">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{names.get(p.participantId) ?? "—"}</p>
              <p className="text-muted-foreground truncate text-xs tabular-nums">
                {formatPrice(p.principal)} + {formatPrice(profitOf(p.principal, p.profitBp))}
                {p.reinvested && " · дахин орсон"} · {formatDate(p.createdAt)}
              </p>
            </div>
            <Badge
              variant={p.status === "ordered" ? "default" : "secondary"}
              className="shrink-0 whitespace-nowrap"
            >
              {POSITION_STATUS_LABEL[p.status]}
            </Badge>
          </li>
        ))}
      </ol>
    </div>
  );
}

function OfferingCard({
  offering: o,
  queue,
  names,
  variant,
  sales,
  prices,
  handlers,
}: {
  offering: FbOffering;
  queue: FbPosition[];
  names: Map<string, string>;
  variant: FbSealedVariant | null;
  sales: FbSale[];
  prices: FbPriceChange[];
  handlers: OfferingHandlers;
}) {
  const [open, setOpen] = React.useState(false);
  const held = [...holdings(queue)].sort((a, b) => b[1] - a[1]);
  const ordered = queue.filter((p) => p.status === "ordered").length;
  const lead = leadDaysLabel(o.leadDaysMin, o.leadDaysMax);
  const panelId = React.useId();

  return (
    <Card className={cn(!o.isActive && "opacity-70")}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium">
              {o.name} <span className="text-muted-foreground">{o.sizeMl}ml</span>
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {variant ? (
                <Badge variant="secondary" className="gap-1">
                  <Link2 className="size-3" aria-hidden /> Сайттай холбоотой
                </Badge>
              ) : (
                <Badge variant="outline">Гараар бүртгэнэ</Badge>
              )}
              {!o.isActive && <Badge variant="outline">Идэвхгүй</Badge>}
              {o.proposedBy && (
                <span className="text-muted-foreground">
                  Санал: {names.get(o.proposedBy) ?? "—"}
                </span>
              )}
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`${o.name} — үйлдэл`}>
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => handlers.onEdit(o)}>
                <Pencil className="size-4" /> Засах
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!o.isActive} onSelect={() => handlers.onJoin(o)}>
                <UserPlus className="size-4" /> Оролцогч оруулах
              </DropdownMenuItem>
              {!o.extraVariantId && (
                <DropdownMenuItem onSelect={() => handlers.onSale(o)}>
                  <ReceiptText className="size-4" /> Зарагдсан гэж бүртгэх
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
          <Fact label="Үнэ">{formatPrice(o.price)}</Fact>
          <Fact label="Ашиг">
            {bpToPercent(o.profitBp)}% · {formatPrice(profitOf(o.price, o.profitBp))}
          </Fact>
          <Fact label="Ирэх хугацаа">{lead ?? "—"}</Fact>
          <Fact label={variant ? "Сайт дээр" : "Дараалал"}>
            {variant
              ? `${variant.onHand} ширхэг · дараалал ${queue.length}`
              : `${queue.length}${ordered ? ` (${ordered} захиалсан)` : ""}`}
          </Fact>
        </dl>

        {held.length > 0 && (
          <p className="flex flex-wrap gap-1.5">
            {held.map(([id, n]) => (
              <Badge key={id} variant="secondary" className="tabular-nums">
                {names.get(id) ?? "—"} · {n}
              </Badge>
            ))}
          </p>
        )}

        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          <ChevronDown className={cn("size-4", open && "rotate-180")} aria-hidden />
          Дараалал, түүх
        </Button>

        {open && (
          <div id={panelId} className="space-y-4">
            <QueuePanel queue={queue} names={names} />
            {sales.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-muted-foreground text-xs font-medium">Сүүлийн борлуулалт</p>
                <ul className="space-y-1 text-sm">
                  {sales.slice(0, 10).map((s) => (
                    <li key={s.id} className="flex flex-wrap gap-x-3">
                      <span className="text-muted-foreground tabular-nums">
                        {formatDate(s.soldAt)}
                      </span>
                      <span>
                        {s.participantId ? (names.get(s.participantId) ?? "—") : "Оролцогчгүй"}
                      </span>
                      {s.participantId && (
                        <span className="tabular-nums">
                          {formatPrice(s.principal)} + {formatPrice(s.profit)}
                          {s.reinvested && " · дахин орсон"}
                        </span>
                      )}
                      <span className="text-muted-foreground">
                        {s.orderNo ?? "Гараар"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {prices.length > 1 && (
              <div className="space-y-1.5">
                <p className="text-muted-foreground text-xs font-medium">Үнийн түүх</p>
                <ul className="space-y-1 text-sm tabular-nums">
                  {prices.map((p) => (
                    <li key={p.changedAt} className="flex gap-3">
                      <span className="text-muted-foreground">{formatDate(p.changedAt)}</span>
                      <span>
                        {formatPrice(p.price)} · {bpToPercent(p.profitBp)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Бараа бүр карт — үнэ, ашиг, хугацаа, хэн хэдээр орсон, дараалал. */
export function OfferingsTab({
  offerings,
  participants,
  queues,
  variants,
  sales,
  priceHistory,
  handlers,
}: {
  offerings: FbOffering[];
  participants: FbParticipant[];
  queues: Map<string, FbPosition[]>;
  variants: FbSealedVariant[];
  sales: FbSale[];
  priceHistory: FbPriceChange[];
  handlers: OfferingHandlers;
}) {
  const names = React.useMemo(
    () => new Map(participants.map((p) => [p.id, p.name])),
    [participants],
  );
  const variantById = new Map(variants.map((v) => [v.id, v]));
  const [showInactive, setShowInactive] = React.useState(false);
  const inactive = offerings.filter((o) => !o.isActive).length;
  const shown = offerings.filter((o) => o.isActive || showInactive);

  return (
    <div className="space-y-3">
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {shown.map((o) => (
          <OfferingCard
            key={o.id}
            offering={o}
            queue={queues.get(o.id) ?? []}
            names={names}
            variant={o.extraVariantId ? (variantById.get(o.extraVariantId) ?? null) : null}
            sales={sales.filter((s) => s.offeringId === o.id)}
            prices={priceHistory.filter((p) => p.offeringId === o.id)}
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
