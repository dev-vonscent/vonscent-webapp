"use client";

import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatPrice } from "@/lib/format";
import { bpToPercent, parseMoney, percentToBp } from "../lib/money";
import type { FbOffering, FbParticipant, FbSealedVariant } from "../types";
import { DialogActions } from "./dialog-actions";
import { useFbAction } from "./use-fb-action";

/** Select-д хоосон утга байж болохгүй тул «сонгоогүй»-г тусгай утгаар. */
const NONE = "none";

const optInt = (s: string) => {
  const t = s.trim();
  if (!t) return null;
  return /^\d+$/u.test(t) ? Number(t) : NaN;
};

/**
 * Бараа нэмэх / засах. Үнэ, хувь солигдвол зөвхөн ШИНЭ оролцоонд хамаарна —
 * дараалалд байгаа нь орох үеийнхээрээ. Сайтын бүтэн үнэртэнтэй холбовол
 * захиалга төлөгдөхөд автоматаар тооцогдоно.
 */
export function OfferingDialog({
  open,
  onOpenChange,
  offering,
  participants,
  variants,
  takenVariantIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offering: FbOffering | null;
  participants: FbParticipant[];
  variants: FbSealedVariant[];
  /** Өөр бараатай холбогдсон хувилбарууд. */
  takenVariantIds: Set<string>;
}) {
  const { run, busy } = useFbAction();
  const [name, setName] = React.useState("");
  const [sizeMl, setSizeMl] = React.useState("");
  const [price, setPrice] = React.useState("");
  const [percent, setPercent] = React.useState("");
  const [leadMin, setLeadMin] = React.useState("");
  const [leadMax, setLeadMax] = React.useState("");
  const [proposedBy, setProposedBy] = React.useState(NONE);
  const [variantId, setVariantId] = React.useState(NONE);
  const [isActive, setIsActive] = React.useState(true);
  const [error, setError] = React.useState<string>();

  React.useEffect(() => {
    if (!open) return;
    setName(offering?.name ?? "");
    setSizeMl(offering ? String(offering.sizeMl) : "100");
    setPrice(offering ? String(offering.price) : "");
    setPercent(offering ? bpToPercent(offering.profitBp) : "");
    setLeadMin(offering?.leadDaysMin != null ? String(offering.leadDaysMin) : "");
    setLeadMax(offering?.leadDaysMax != null ? String(offering.leadDaysMax) : "");
    setProposedBy(offering?.proposedBy ?? NONE);
    setVariantId(offering?.extraVariantId ?? NONE);
    setIsActive(offering?.isActive ?? true);
    setError(undefined);
  }, [open, offering]);

  const priceChanged =
    offering != null &&
    (parseMoney(price) !== offering.price || percentToBp(percent) !== offering.profitBp);

  async function submit() {
    const ml = optInt(sizeMl);
    const p = parseMoney(price);
    const bp = percentToBp(percent);
    const min = optInt(leadMin);
    const max = optInt(leadMax);
    if (!name.trim()) return setError("Нэр оруулна уу.");
    if (ml == null || Number.isNaN(ml) || ml < 1) return setError("Хэмжээ (ml) оруулна уу.");
    if (p == null || p < 1) return setError("Худалдаалах үнэ оруулна уу.");
    if (bp == null) return setError("Ашгийн хувь 0–100 хооронд байна.");
    if (Number.isNaN(min) || Number.isNaN(max)) return setError("Хугацааг хоногоор бичнэ үү.");
    if (min != null && max != null && max < min) return setError("Дээд хугацаа доодоос бага байна.");
    const res = await run(
      {
        action: "offering.save",
        id: offering?.id ?? null,
        name,
        sizeMl: ml,
        price: p,
        profitBp: bp,
        leadDaysMin: min,
        leadDaysMax: max,
        proposedBy: proposedBy === NONE ? null : proposedBy,
        extraVariantId: variantId === NONE ? null : variantId,
        isActive,
        sort: offering?.sort ?? 0,
      },
      offering ? "Бараа хадгалагдлаа" : "Бараа нэмэгдлээ",
    );
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={busy ? () => {} : onOpenChange}
      title={offering ? "Бараа засах" : "Бараа нэмэх"}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Нэр">
          <Input
            value={name}
            maxLength={120}
            placeholder="Creed Aventus"
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Хэмжээ (ml)">
            <Input
              inputMode="numeric"
              value={sizeMl}
              onChange={(e) => setSizeMl(e.target.value)}
              className="tabular-nums"
            />
          </Field>
          <Field label="Ашгийн хувь (%)">
            <Input
              inputMode="decimal"
              value={percent}
              placeholder="15"
              onChange={(e) => setPercent(e.target.value)}
              className="tabular-nums"
            />
          </Field>
        </div>
        <Field
          label="Худалдаалах үнэ (₮)"
          hint={
            priceChanged
              ? "Дараалалд байгаа оролцоо хуучин үнэ, хувиараа үлдэнэ."
              : "Бүтэн савны үнэ — оролцогч энэ дүнгээр орно."
          }
        >
          <Input
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="tabular-nums"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ирэх хугацаа, доод (хоног)">
            <Input
              inputMode="numeric"
              value={leadMin}
              onChange={(e) => setLeadMin(e.target.value)}
              className="tabular-nums"
            />
          </Field>
          <Field label="Дээд (хоног)">
            <Input
              inputMode="numeric"
              value={leadMax}
              onChange={(e) => setLeadMax(e.target.value)}
              className="tabular-nums"
            />
          </Field>
        </div>
        <Field
          label="Сайтын бараа"
          hint="Холбовол сайт дээр зарагдаж төлбөр төлөгдөхөд дарааллын эхний оролцогчид автоматаар олгоно."
        >
          <Select value={variantId} onValueChange={setVariantId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Холбоогүй — гараар бүртгэнэ</SelectItem>
              {variants.map((v) => (
                <SelectItem
                  key={v.id}
                  value={v.id}
                  disabled={takenVariantIds.has(v.id) && v.id !== offering?.extraVariantId}
                >
                  {v.label} · {formatPrice(v.price)}
                  {!v.published && " (нийтлээгүй)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Санал болгосон">
          <Select value={proposedBy} onValueChange={setProposedBy}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Vonscent</SelectItem>
              {participants
                .filter((p) => !p.isHouse)
                .map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>
        {offering && (
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="fb-o-active"
              checked={isActive}
              onCheckedChange={(v) => setIsActive(v === true)}
              className="mt-0.5"
            />
            <Label htmlFor="fb-o-active" className="text-sm/snug font-normal">
              Идэвхтэй — идэвхгүй бол шинээр орох, автоматаар дахин орох боломжгүй
              (дараалалд байгаа нь хэвээр)
            </Label>
          </div>
        )}
        <DialogActions
          busy={busy}
          error={error}
          submitLabel="Хадгалах"
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </ResponsiveDialog>
  );
}
