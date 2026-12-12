"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { mutateJson } from "@/features/admin/lib/mutate";
import { FINANCE_DELIVERY_COST_DEFAULT } from "@/lib/constants";
import { formatDateTime, formatPrice } from "@/lib/format";
import { toast } from "@/lib/toast";

/**
 * Захиалгын «Санхүү» хэсэг (0218, туг `finance_report`):
 *   · courier-т төлсөн хүргэлтийн зардал — хоосон = анхдагч (орон нутгийн
 *     дайвар г.м. ялгаатай бол засна),
 *   · буцаалтын хүсэлт — түр тэмдэглэгээ (слайд 15),
 *   · дахин хүргэлт — буруу/дутуу хүргэлтийн тоо (зардал тайланд орохгүй).
 * Төлбөр орох мөчийн барааны ба материалын өртөг мэдээлэл болж харагдана.
 */
export function OrderFinancePanel({
  orderId,
  deliveryCost,
  shippingFee,
  returnRequestedAt,
  redeliveryCount,
  goodsCost,
  materialCost,
}: {
  orderId: string;
  deliveryCost: number | null;
  shippingFee: number;
  returnRequestedAt: string | null;
  redeliveryCount: number;
  /** Мөрүүдийн `cost_amount`-ийн нийлбэр; null = snapshot-гүй. */
  goodsCost: number | null;
  materialCost: number | null;
}) {
  const router = useRouter();
  const [cost, setCost] = React.useState(
    deliveryCost === null ? "" : String(deliveryCost),
  );
  const [busy, setBusy] = React.useState(false);
  const effective = deliveryCost ?? FINANCE_DELIVERY_COST_DEFAULT;

  async function patch(body: Record<string, unknown>, success: string) {
    setBusy(true);
    const ok = await mutateJson(
      `/api/admin/orders/${orderId}/finance`,
      "PATCH",
      body,
      "Хадгалж чадсангүй",
    );
    setBusy(false);
    if (!ok) return;
    toast.success(success);
    router.refresh();
  }

  const dirty = cost !== (deliveryCost === null ? "" : String(deliveryCost));

  return (
    <div className="space-y-4">
      <h2 className="font-medium">Санхүү</h2>

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void patch(
            { deliveryCost: cost === "" ? null : Number(cost) },
            "Хүргэлтийн зардал хадгалагдлаа.",
          );
        }}
      >
        <Field
          label="Хүргэлтийн зардал (courier)"
          hint={`Хоосон = ${formatPrice(FINANCE_DELIVERY_COST_DEFAULT)}. Хэрэглэгч ${formatPrice(shippingFee)} төлсөн.`}
        >
          <Input
            inputMode="numeric"
            className="tabular-nums"
            placeholder={String(FINANCE_DELIVERY_COST_DEFAULT)}
            value={cost}
            onChange={(e) => setCost(e.target.value.replace(/\D/gu, ""))}
          />
        </Field>
        {dirty && (
          <Button type="submit" size="sm" disabled={busy}>
            Хадгалах
          </Button>
        )}
      </form>

      <dl className="space-y-1 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Хүргэлтийн цэвэр зардал</dt>
          <dd className="tabular-nums">
            {formatPrice(effective - shippingFee)}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Барааны өртөг</dt>
          <dd className="tabular-nums">
            {goodsCost === null ? "—" : formatPrice(goodsCost)}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Материалын зардал</dt>
          <dd className="tabular-nums">
            {materialCost === null ? "—" : formatPrice(materialCost)}
          </dd>
        </div>
      </dl>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm">Дахин хүргэлт</span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="Дахин хүргэлтийг хасах"
              disabled={busy || redeliveryCount === 0}
              onClick={() =>
                void patch(
                  { redeliveryCount: redeliveryCount - 1 },
                  "Хадгалагдлаа.",
                )
              }
            >
              <Minus />
            </Button>
            <span className="w-6 text-center tabular-nums">
              {redeliveryCount}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="Дахин хүргэлт нэмэх"
              disabled={busy}
              onClick={() =>
                void patch(
                  { redeliveryCount: redeliveryCount + 1 },
                  "Хадгалагдлаа.",
                )
              }
            >
              <Plus />
            </Button>
          </div>
        </div>

        {returnRequestedAt ? (
          <div className="bg-muted/50 flex items-center justify-between gap-3 rounded-lg p-3 text-sm">
            <span>
              Буцаалтын хүсэлт
              <span className="text-muted-foreground block text-xs">
                {formatDateTime(returnRequestedAt)}
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() =>
                void patch({ returnRequested: false }, "Хүсэлтийг цуцаллаа.")
              }
            >
              Цуцлах
            </Button>
          </div>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            disabled={busy}
            onClick={() =>
              void patch(
                { returnRequested: true },
                "Буцаалтын хүсэлт тэмдэглэгдлээ.",
              )
            }
          >
            <Undo2 /> Буцаалтын хүсэлт тэмдэглэх
          </Button>
        )}
      </div>
    </div>
  );
}
