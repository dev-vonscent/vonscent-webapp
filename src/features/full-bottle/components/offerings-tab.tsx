"use client";

import * as React from "react";
import {
  ChevronDown,
  MoreHorizontal,
  Pencil,
  ReceiptText,
  UserPlus,
  ListOrdered,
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
import { formatDate, formatDateTime, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { POSITION_STATUS_LABEL } from "../lib/labels";
import {
  bpToPercent,
  leadDaysLabel,
  payoutLabel,
  profitOf,
} from "../lib/money";
import type {
  FbOffering,
  FbParticipant,
  FbPosition,
  FbPriceChange,
  FbSale,
} from "../types";
import { QueueFlow } from "./queue-flow";
import { ProductThumb } from "./variant-picker";

const VARIANT_STATUS: Record<string, string> = {
  draft: "Сайтад нийтлээгүй",
  archived: "Сайтаас архивласан",
};

export interface OfferingHandlers {
  onEdit: (o: FbOffering) => void;
  onJoin: (o: FbOffering) => void;
  onSale: (o: FbOffering) => void;
  onQueue: (o: FbOffering) => void;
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

/**
 * Дараалал: хэн, хэзээ орсон — эхнийх нь дараагийн зарагдахад авна. Эрэмбийг
 * «Засах»-аас өөрчилнө.
 */
function QueuePanel({
  queue,
  names,
}: {
  queue: FbPosition[];
  names: Map<string, string>;
}) {
  if (queue.length === 0) {
    return <p className="text-muted-foreground text-sm">Дараалал хоосон.</p>;
  }
  return (
    <ol className="divide-border divide-y rounded-lg border">
      {queue.map((p, i) => (
        <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
          <span className="text-muted-foreground w-5 shrink-0 text-right tabular-nums">
            {i + 1}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {names.get(p.participantId) ?? "—"}
            </p>
            <p className="text-muted-foreground truncate text-xs tabular-nums">
              {payoutLabel(p.principal, profitOf(p.principal, p.profitBp))}
              {p.reinvested && " · дахин орсон"} · {formatDateTime(p.createdAt)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function OfferingCard({
  offering: o,
  queue,
  names,
  sales,
  prices,
  handlers,
}: {
  offering: FbOffering;
  queue: FbPosition[];
  names: Map<string, string>;
  sales: FbSale[];
  prices: FbPriceChange[];
  handlers: OfferingHandlers;
}) {
  const [open, setOpen] = React.useState(false);
  const lead = leadDaysLabel(o.leadDaysMin, o.leadDaysMax);
  const panelId = React.useId();
  const variant = o.variant;
  const meta = [
    o.brand,
    o.sizeMl ? `${o.sizeMl}ml` : null,
    variant ? `сайт дээр ${variant.available} ширхэг` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card className={cn(!o.isActive && "opacity-70")}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <ProductThumb src={o.imageUrl} className="size-12" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium">{o.name}</p>
            <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
              {meta && <span>{meta}</span>}
              {!variant && <Badge variant="outline">Сайтын бараагүй</Badge>}
              {variant && VARIANT_STATUS[variant.status] && (
                <Badge variant="outline">
                  {VARIANT_STATUS[variant.status]}
                </Badge>
              )}
              {!o.isActive && <Badge variant="outline">Идэвхгүй</Badge>}
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${o.name} — үйлдэл`}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => handlers.onEdit(o)}>
                <Pencil className="size-4" /> Засах
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!o.isActive}
                onSelect={() => handlers.onJoin(o)}
              >
                <UserPlus className="size-4" /> Оролцогч оруулах
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={queue.length === 0}
                onSelect={() => handlers.onQueue(o)}
              >
                <ListOrdered className="size-4" /> Дараалал засах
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
          <Fact label="Үнэ">{o.price > 0 ? formatPrice(o.price) : "—"}</Fact>
          <Fact label="Ашиг">
            {bpToPercent(o.profitBp)}% ·{" "}
            {formatPrice(profitOf(o.price, o.profitBp))}
          </Fact>
          <Fact label="Ирэх хугацаа">{lead ?? "—"}</Fact>
          <Fact label="Дараалал">{queue.length}</Fact>
        </dl>

        <QueueFlow queue={queue} names={names} />

        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          <ChevronDown
            className={cn("size-4", open && "rotate-180")}
            aria-hidden
          />
          Дараалал, түүх
        </Button>

        {open && (
          <div id={panelId} className="space-y-4">
            <QueuePanel queue={queue} names={names} />
            {sales.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-muted-foreground text-xs font-medium">
                  Зарагдсан
                </p>
                <ul className="divide-border divide-y rounded-lg border">
                  {sales.slice(0, 20).map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center gap-3 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {s.participantId
                            ? (names.get(s.participantId) ?? "—")
                            : "Дараалал хоосон үед"}
                        </p>
                        <p className="text-muted-foreground truncate text-xs tabular-nums">
                          {s.participantId &&
                            `${payoutLabel(s.principal, s.profit)} · `}
                          {formatDateTime(s.soldAt)} · {s.orderNo ?? "Гараар"}
                        </p>
                      </div>
                      {s.participantId && (
                        <Badge
                          variant="secondary"
                          className="shrink-0 whitespace-nowrap"
                        >
                          {POSITION_STATUS_LABEL.sold}
                        </Badge>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {prices.length > 1 && (
              <div className="space-y-1.5">
                <p className="text-muted-foreground text-xs font-medium">
                  Ашгийн хувийн түүх
                </p>
                <ul className="space-y-1 text-sm tabular-nums">
                  {prices.map((p) => (
                    <li key={p.changedAt} className="flex gap-3">
                      <span className="text-muted-foreground">
                        {formatDate(p.changedAt)}
                      </span>
                      <span>{bpToPercent(p.profitBp)}%</span>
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
  sales,
  priceHistory,
  handlers,
}: {
  offerings: FbOffering[];
  participants: FbParticipant[];
  queues: Map<string, FbPosition[]>;
  sales: FbSale[];
  priceHistory: FbPriceChange[];
  handlers: OfferingHandlers;
}) {
  const names = React.useMemo(
    () => new Map(participants.map((p) => [p.id, p.name])),
    [participants],
  );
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
