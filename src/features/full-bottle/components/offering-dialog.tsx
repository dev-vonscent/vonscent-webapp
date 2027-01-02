"use client";

import * as React from "react";
import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { formatPrice } from "@/lib/format";
import { bpToPercent, percentToBp, profitOf } from "../lib/money";
import type { FbOffering, FbSealedVariant } from "../types";
import { DrawerPortalContext } from "@/features/admin/components/form-drawer";
import { DialogActions } from "./dialog-actions";
import { useFbAction } from "./use-fb-action";
import { SealedVariantPicker, VariantSummary } from "./variant-picker";

const optInt = (s: string) => {
  const t = s.trim();
  if (!t) return null;
  return /^\d+$/u.test(t) ? Number(t) : NaN;
};

/**
 * Бараа нэмэх / засах. Нэр, хэмжээ, үнэ нь «Нэмэлт бараа → Бүтэн үнэртэн»-ээс
 * (0244) — энд сайтын бараагаа сонгоод ашгийн хувь, ирэх хугацааг л бичнэ.
 * Үүсгэсний дараа бараа солигдохгүй; хувь, хугацаа өөрчлөгдөнө. Дарааллыг
 * «Дараалал засах» (queue-dialog) дээр.
 */
export function OfferingDialog({
  open,
  onOpenChange,
  offering,
  variants,
  takenVariantIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offering: FbOffering | null;
  /** Засах барааны одоогийн дараалал (seq-ээр). */
  /** Сонгож болох сайтын бүтэн үнэртнүүд. */
  variants: FbSealedVariant[];
  /** Санд аль хэдийн холбогдсон хувилбарууд. */
  takenVariantIds: Set<string>;
}) {
  const { run, busy } = useFbAction();
  const [variant, setVariant] = React.useState<FbSealedVariant | null>(null);
  const [percent, setPercent] = React.useState("");
  const [leadMin, setLeadMin] = React.useState("");
  const [leadMax, setLeadMax] = React.useState("");
  const [isActive, setIsActive] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const [portal, setPortal] = React.useState<HTMLFormElement | null>(null);

  // Нээх бүрт л эхний утга (render-ийн үеийн шинэчлэл — React-ийн зөвлөмж):
  // сервер шинэчлэгдэхэд засварыг дарахгүй.
  const [openedFor, setOpenedFor] = React.useState<string | null>(null);
  const key = open ? (offering?.id ?? "new") : null;
  if (key !== openedFor) {
    setOpenedFor(key);
    if (key) {
      setVariant(null);
      setPercent(offering ? bpToPercent(offering.profitBp) : "");
      setLeadMin(
        offering?.leadDaysMin != null ? String(offering.leadDaysMin) : "",
      );
      setLeadMax(
        offering?.leadDaysMax != null ? String(offering.leadDaysMax) : "",
      );
      setIsActive(offering?.isActive ?? true);
      setError(undefined);
    }
  }

  /** Засахад: холбоотой бол тэр, холбоогүй (хуучин) бол шинээр сонгоно. */
  const linked = offering?.variant ?? null;
  const needsPick = !offering || !offering.extraVariantId;
  const price = linked?.price ?? variant?.price ?? offering?.price ?? 0;
  const bp = percentToBp(percent);
  const profitChanged =
    offering != null && bp != null && bp !== offering.profitBp;

  async function submit() {
    const min = optInt(leadMin);
    const max = optInt(leadMax);
    if (needsPick && !offering && !variant)
      return setError("Сайтын бүтэн үнэртнээ сонгоно уу.");
    if (bp == null) return setError("Ашгийн хувь 0–100 хооронд байна.");
    if (Number.isNaN(min) || Number.isNaN(max))
      return setError("Хугацааг хоногоор бичнэ үү.");
    if (min != null && max != null && max < min)
      return setError("Дээд хугацаа доодоос бага байна.");
    const res = await run(
      {
        action: "offering.save",
        id: offering?.id ?? null,
        extraVariantId: needsPick ? (variant?.id ?? null) : null,
        profitBp: bp,
        leadDaysMin: min,
        leadDaysMax: max,
        isActive,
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
      description={
        offering
          ? undefined
          : "Нэр, хэмжээ, үнэ нь «Нэмэлт бараа → Бүтэн үнэртэн»-ээс ирнэ."
      }
    >
      <form
        ref={setPortal}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {/* Хайлтын popup-ыг dialog дотор portal хийнэ — `<body>`-д гарвал Radix
            modal дарах, фокусыг хориглоно (customer-picker-ийн адил). */}
        <DrawerPortalContext.Provider value={portal}>
          {linked || variant ? (
            <VariantSummary
              variant={(linked ?? variant)!}
              onClear={linked ? undefined : () => setVariant(null)}
            />
          ) : (
            <Field
              label="Бараа"
              hint={
                offering
                  ? "Сайтын бараатай холбоогүй байна — холбовол захиалга төлөгдөхөд автоматаар тооцогдоно."
                  : "Сайт дээр зарагдаж төлбөр төлөгдөхөд дарааллын эхний оролцогчид автоматаар олгоно."
              }
            >
              {variants.length === 0 ? (
                <p className="text-muted-foreground bg-muted/40 rounded-md px-3 py-2.5 text-sm">
                  Сонгох бүтэн үнэртэн алга.{" "}
                  <Link
                    href="/admin/extras?tab=sealed"
                    className="text-foreground underline"
                  >
                    Нэмэлт бараа
                  </Link>{" "}
                  хэсэгт эхлээд нэмнэ үү.
                </p>
              ) : (
                <SealedVariantPicker
                  variants={variants}
                  value={variant}
                  onChange={setVariant}
                  takenIds={takenVariantIds}
                />
              )}
            </Field>
          )}

          <Field
            label="Ашгийн хувь (%)"
            hint={
              profitChanged
                ? "Дараалалд байгаа оролцоо хуучин хувиараа үлдэнэ."
                : bp != null && price > 0
                  ? `Нэг саванд ${formatPrice(profitOf(price, bp))} ашиг.`
                  : undefined
            }
          >
            <Input
              inputMode="decimal"
              value={percent}
              placeholder="15"
              onChange={(e) => setPercent(e.target.value)}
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

          {offering && (
            <div className="flex items-start gap-2.5">
              <Checkbox
                id="fb-o-active"
                checked={isActive}
                onCheckedChange={(v) => setIsActive(v === true)}
                className="mt-0.5"
              />
              <Label htmlFor="fb-o-active" className="text-sm/snug font-normal">
                Идэвхтэй — идэвхгүй бол шинээр орох, автоматаар дахин орох
                боломжгүй (дараалалд байгаа нь хэвээр)
              </Label>
            </div>
          )}
          <DialogActions
            busy={busy}
            error={error}
            submitLabel={offering ? "Хадгалах" : "Нэмэх"}
            onCancel={() => onOpenChange(false)}
          />
        </DrawerPortalContext.Provider>
      </form>
    </ResponsiveDialog>
  );
}
