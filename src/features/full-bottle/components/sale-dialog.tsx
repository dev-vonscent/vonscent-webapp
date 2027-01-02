"use client";

import * as React from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { offeringLabel } from "../lib/labels";
import { parseMoney } from "../lib/money";
import type { FbOffering } from "../types";
import { DialogActions } from "./dialog-actions";
import { useFbAction } from "./use-fb-action";

/**
 * Сайтын бараатай холбоогүй барааны борлуулалтыг гараар бүртгэх (сайтаас
 * гадуур зарагдсан г.м.). Дарааллын эхнээс тооцогдоно.
 */
export function SaleDialog({
  open,
  onOpenChange,
  offering,
  queued,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offering: FbOffering | null;
  queued: number;
}) {
  const { run, busy } = useFbAction();
  const [qty, setQty] = React.useState("1");
  const [price, setPrice] = React.useState("");
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string>();

  React.useEffect(() => {
    if (!open) return;
    setQty("1");
    setPrice(offering ? String(offering.price) : "");
    setNote("");
    setError(undefined);
  }, [open, offering]);

  async function submit() {
    if (!offering) return;
    const n = /^\d+$/u.test(qty.trim()) ? Number(qty) : NaN;
    const p = parseMoney(price);
    if (!(n >= 1 && n <= 50)) return setError("Ширхэг 1–50.");
    if (p == null || p < 0) return setError("Зарсан үнэ оруулна уу.");
    const res = await run(
      { action: "sale", offeringId: offering.id, qty: n, soldPrice: p, note },
      "Борлуулалт бүртгэгдлээ",
    );
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={busy ? () => {} : onOpenChange}
      title="Зарагдсан гэж бүртгэх"
      description={
        offering
          ? `${offeringLabel(offering)} · дараалалд ${queued}`
          : undefined
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ширхэг">
            <Input
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="tabular-nums"
            />
          </Field>
          <Field label="Зарсан үнэ (₮)" hint="Нэг ширхгийн">
            <Input
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="tabular-nums"
            />
          </Field>
        </div>
        <p className="text-muted-foreground text-xs">
          Дарааллын эхний оролцогчид орох үеийнх нь үнэ + ашиг олгогдоно. Буцаах
          боломжгүй.
        </p>
        <Field label="Тэмдэглэл">
          <Input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <DialogActions
          busy={busy}
          error={error}
          submitLabel="Бүртгэх"
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </ResponsiveDialog>
  );
}
