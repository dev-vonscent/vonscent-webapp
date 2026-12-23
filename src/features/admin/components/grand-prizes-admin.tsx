"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  Clock,
  Coins,
  Gift,
  Loader2,
  Package,
  Sparkles,
  Ticket,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { mutateJson } from "@/features/admin/lib/mutate";
import { toast } from "@/lib/toast";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GrandAdminRow } from "@/features/admin/api";
import { CustomerLink, InfoChip } from "@/features/admin/components/info-chip";
import type { GrandPrizeState } from "@/features/lucky-wheel/types";

const STATE: Record<
  GrandPrizeState,
  { label: string; variant: "gold" | "secondary" | "outline" }
> = {
  choose: { label: "Багц сонгоогүй", variant: "gold" },
  ready: { label: "Дараагийн захиалгад", variant: "gold" },
  in_order: { label: "Захиалгад орсон", variant: "secondary" },
  delivered: { label: "Хүргэгдсэн", variant: "outline" },
  expired: { label: "Хугацаа дууссан", variant: "outline" },
};

const ORDER: GrandPrizeState[] = [
  "choose",
  "ready",
  "in_order",
  "delivered",
  "expired",
];

const GENDER = { male: "Эрэгтэй", female: "Эмэгтэй" } as const;

/** Энэ шагналыг хожсон эргүүлэлт ямар эрхээр хийгдсэн. */
function SpinSource({ row: r }: { row: GrandAdminRow }) {
  if (r.spinType === "paid") {
    return (
      <InfoChip icon={Coins} title="Эргүүлэлтийн эрх">
        {r.pointsSpent.toLocaleString("en-US")} V point-оор
      </InfoChip>
    );
  }
  if (r.spinType === "order") {
    return (
      <InfoChip
        icon={Ticket}
        title="Эргүүлэх эрх өгсөн захиалга"
        href={r.creditOrderId ? `/admin/orders/${r.creditOrderId}` : undefined}
      >
        Захиалгын эрх{r.creditOrderNo ? ` · ${r.creditOrderNo}` : ""}
      </InfoChip>
    );
  }
  return (
    <InfoChip icon={Sparkles} title="Эргүүлэлтийн эрх">
      Үнэгүй
    </InfoChip>
  );
}

/**
 * The physical prizes — grand 2ml bundles (0165) and products (0170) — from
 * win to doorstep. Most of the journey runs itself — the customer picks a
 * bundle (a product needs no pick), it rides with their next order, the
 * order's status settles it. Staff step in only for the edges:
 * hand a prize over outside an order, or give an expired one more time.
 */
export function GrandPrizesAdmin({ rows }: { rows: GrandAdminRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);

  const counts = Object.fromEntries(
    ORDER.map((s) => [s, rows.filter((r) => r.state === s).length]),
  ) as Record<GrandPrizeState, number>;
  // Every prize, newest first — the state badge and the counts above say
  // which still need someone.
  const visible = rows;

  async function act(id: string, body: Record<string, unknown>, done: string) {
    setBusy(id);
    const ok = await mutateJson(
      "/api/admin/lucky-wheel",
      "PATCH",
      { spinId: id, ...body },
      "Хадгалж чадсангүй",
    );
    setBusy(null);
    if (ok) {
      toast.success(done);
      router.refresh();
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Gift className="size-4" />
        Бодит шагнал (нийт {rows.length})
      </h2>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {ORDER.map((s) => (
          <Card key={s}>
            <CardContent className="p-3">
              <p className="text-muted-foreground text-xs">{STATE[s].label}</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {counts[s]}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {visible.length > 0 && (
        <Card>
          <CardContent className="divide-muted/60 divide-y p-0">
            {visible.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <CustomerLink userId={r.userId}>{r.customer}</CustomerLink>
                    {r.phone && (
                      <span className="text-muted-foreground font-normal">
                        {r.phone}
                      </span>
                    )}
                    <Badge variant={STATE[r.state].variant}>
                      {STATE[r.state].label}
                    </Badge>
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <InfoChip icon={CalendarDays}>
                      Хожсон {formatDate(r.wonAt)}
                    </InfoChip>
                    <SpinSource row={r} />
                    {r.kind === "product" && (
                      <InfoChip icon={Gift} title="Шагнал">
                        {r.productName ?? r.label}
                        {r.ml ? ` ${r.ml}мл` : ""}
                      </InfoChip>
                    )}
                    {r.bundleName && (
                      <InfoChip icon={Gift} title="Шагналын багц">
                        {r.gender ? `${GENDER[r.gender]}: ` : ""}
                        {r.bundleName}
                      </InfoChip>
                    )}
                    {r.orderNo && r.orderId && (
                      <InfoChip
                        icon={Package}
                        title="Шагнал хамт явсан захиалга"
                        href={`/admin/orders/${r.orderId}`}
                      >
                        Илгээсэн · {r.orderNo}
                      </InfoChip>
                    )}
                    {r.expiresAt &&
                      (r.state === "choose" ||
                        r.state === "ready" ||
                        r.state === "expired") && (
                        <InfoChip
                          icon={Clock}
                          className={cn(
                            r.state === "expired" &&
                              "bg-destructive/10 text-destructive",
                          )}
                        >
                          {r.state === "expired" ? "Дууссан" : "Дуусах"}{" "}
                          {formatDate(r.expiresAt)}
                        </InfoChip>
                      )}
                  </div>
                </div>

                <div className="flex shrink-0 gap-2">
                  {r.state === "expired" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy === r.id}
                      onClick={() =>
                        act(r.id, { extend: true }, "14 хоногоор сунгалаа")
                      }
                    >
                      {busy === r.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CalendarPlus className="size-4" />
                      )}
                      Сунгах
                    </Button>
                  )}
                  {(r.state === "choose" || r.state === "ready") && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy === r.id}
                      title="Захиалгаас гадуур гардуулсан бол"
                      onClick={() =>
                        act(
                          r.id,
                          { fulfilled: true },
                          "Хүргэсэн гэж тэмдэглэлээ",
                        )
                      }
                    >
                      {busy === r.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Check className="size-4" />
                      )}
                      Гараар хүргэсэн
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </section>
  );
}
