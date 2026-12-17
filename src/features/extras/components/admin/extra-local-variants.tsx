"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { PackagePlus, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { adminFetch } from "@/features/admin/lib/mutate";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { AdminExtraVariant } from "../../types";
import { newKey, type DraftVariant } from "./extra-draft";
import { DatePicker } from "@/features/admin/components/date-picker";
import { formatPrice } from "@/lib/format";
import { ubToday } from "@/lib/time";
import { purchaseDateBounds } from "@/lib/validators/extras";
import { ExtraImagesField } from "./extra-images-field";
import { ExtraStockDialog } from "./extra-stock-dialog";

/**
 * Хувилбарын хэлбэр ангиллаас (plan §18.4):
 *   bottle — хоосон/бүтэн шил: ганц мөр, нэргүй (batch code хасагдсан,
 *            0227) — үнэ, үлдэгдэл л;
 *   gift  — гоёмсог бэлгийн сав: чөлөөт нэр, хэмжээ, өөрийн зураг;
 *   plain — шприц г.м.: нэр, үнэ, өөрийн зураг (5ml / 10ml / 20ml).
 */
export type LocalVariantKind = "bottle" | "gift" | "plain";

/**
 * Энгийн барааны хувилбар: «Нэр · Үнэ (₮) · Үлдэгдэл · Зарна» хүснэгт (plan §7.2).
 *
 * Нөөц зөвхөн худалдан авалтаар (үнэ, огноотой) орж тайланд зарлага болно
 * (0153). Шинэ мөрөнд «Эхний нөөц»-ийг шууд бичнэ — хадгалахад хувилбартай
 * НЭГ transaction-д худалдан авалт болно (0158). Хадгалсан мөрийн тоог
 * зөвхөн цонхоор (зөрчил шалгалттай) — маягт тоог хэзээ ч дарж бичихгүй.
 * Хадгалсан хувилбар устахгүй, идэвхгүй болно (захиалгын түүх түүнийг заадаг).
 */
export function ExtraLocalVariants({
  kind = "plain",
  costless = false,
  productName,
  variants,
  saved,
  errors,
  onChange,
}: {
  kind?: LocalVariantKind;
  /** Хоосон шил — нөөц нь зөвхөн тоо, авсан үнэ/өдөр асуухгүй (0₮, өнөөдөр). */
  costless?: boolean;
  productName: string;
  variants: DraftVariant[];
  /** Хадгалсан хувилбарын нөөц — id-аар. */
  saved: Map<string, AdminExtraVariant>;
  /** `variants.<i>.label` / `.price` → мессеж. */
  errors: Record<string, string>;
  onChange: (next: DraftVariant[]) => void;
}) {
  const [stockFor, setStockFor] = React.useState<AdminExtraVariant | null>(
    null,
  );
  const update = (i: number, patch: Partial<DraftVariant>) =>
    onChange(variants.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [removing, setRemoving] = React.useState<string | null>(null);

  /**
   * Хадгалсан хувилбарыг хасах (0229) — шууд серверт. Түүхгүй бол бүрмөсөн
   * устна; захиалга/худалдан авалттай бол тайланд үлдэж, маягт, дэлгүүрээс
   * алга болно.
   */
  async function remove(i: number) {
    const v = variants[i]!;
    const stock = v.id ? saved.get(v.id) : undefined;
    if (!v.id) return;
    const ok = await confirm({
      title: `«${v.label || "Хувилбар"}»-ыг хасах уу?`,
      description:
        stock && (stock.onHand ?? 0) > 0
          ? `Үлдэгдэл ${stock.onHand} ширхэг нөөцөөс хасагдана. Захиалга, худалдан авалтын түүх тайланд хэвээр үлдэнэ.`
          : "Маягт, дэлгүүрээс алга болно. Захиалга, худалдан авалтын түүх тайланд хэвээр үлдэнэ.",
      confirmLabel: "Хасах",
      destructive: true,
    });
    if (!ok) return;
    setRemoving(v.id);
    const res = await adminFetch<{ deleted: boolean }>(
      `/api/admin/extras/variants/${v.id}`,
      { method: "DELETE" },
    );
    setRemoving(null);
    if (!res.ok) {
      toast.error(res.error, "Хувилбар хасаж чадсангүй");
      return;
    }
    onChange(variants.filter((_, j) => j !== i));
    toast.success("Хувилбар хасагдлаа");
    router.refresh();
  }

  const nameLabel = "Нэр";
  // Шил: нэрийн багана, зураг, «нэмэх» байхгүй — нэг бараа = нэг шил.
  const bottle = kind === "bottle";
  // Десктопд нэг толгой мөр, мөр бүрт шошгогүй; утсан дээр мөр бүр карт,
  // шошго талбар бүрийн дээр (@2xl:sr-only).
  // Хувилбар бүр өөрийн зурагтай (шилнээс бусад) — мөрийн эхэнд жижиг
  // tile. Бэлгийн саванд хоёр мөр (нэр + хэмжээ) эзэлнэ.
  const gift = kind === "gift";
  const imaged = !bottle;
  const cols = imaged
    ? "@2xl:grid-cols-[5rem_minmax(0,1fr)_7rem_15rem_5.5rem]"
    : "@2xl:grid-cols-[10rem_minmax(0,1fr)_5.5rem]";

  return (
    // Багана нь картын өргөнөөс (container query) — viewport-оор бол
    // 1024–1280px-д хажуугийн самбартай үед хүснэгт картаас халидаг байв.
    <div className="@container space-y-3">
      {imaged && (
        <p className="text-muted-foreground text-xs">
          Хувилбарын зураг заавал биш — хэрэглэгч тэр хувилбарыг сонгоход
          галерей түүн рүү шилжинэ.
        </p>
      )}
      <div className="border-border overflow-hidden rounded-lg @2xl:border">
        <div
          aria-hidden
          className={cn(
            "bg-muted/40 text-muted-foreground hidden gap-3 px-3 py-2 text-xs font-medium @2xl:grid",
            cols,
          )}
        >
          {imaged && <span>Зураг</span>}
          {!bottle && <span>{nameLabel}</span>}
          <span>Зарах үнэ (₮)</span>
          <span>Үлдэгдэл</span>
          <span className="text-center">Зарна</span>
        </div>
        <ul className="space-y-3 @2xl:space-y-0 @2xl:divide-y">
          {variants.map((v, i) => {
            const stock = v.id ? saved.get(v.id) : undefined;
            const labelErr = errors[`variants.${i}.label`];
            const priceErr = errors[`variants.${i}.price`];
            return (
              <li
                key={v.key}
                className={cn(
                  "border-border grid gap-3 rounded-lg border p-3 @2xl:items-start @2xl:rounded-none @2xl:border-0",
                  // Бэлгийн сав утсан дээр: зураг зүүн талд, нэр ба үнэ
                  // хажууд нь доошоо; хэмжээ доор бүтэн өргөнөөр.
                  imaged ? "grid-cols-[5rem_minmax(0,1fr)]" : "grid-cols-2",
                  cols,
                )}
              >
                {imaged && (
                  // Утсан дээр нэр + үнийн хоёр мөр; десктопд бэлгийн саванд
                  // нэр + хэмжээ, бусдад ганц мөр — tile нь өндрийг дүүргэнэ.
                  <div
                    className={cn(
                      "row-span-2 self-stretch @2xl:col-start-1 @2xl:row-start-1",
                      gift ? "@2xl:row-span-2" : "@2xl:row-span-1 @2xl:min-h-20",
                    )}
                  >
                    <span className="sr-only">Хувилбарын зураг</span>
                    <ExtraImagesField
                      fill
                      max={1}
                      value={v.imageUrl ? [v.imageUrl] : []}
                      onChange={(urls) =>
                        update(i, { imageUrl: urls[0] ?? "" })
                      }
                    />
                  </div>
                )}
                {!bottle && (
                  <div
                    className={cn(
                      "space-y-1.5",
                      imaged && "@2xl:col-start-2 @2xl:row-start-1",
                    )}
                  >
                    <Label htmlFor={`${v.key}-label`} className="@2xl:sr-only">
                      {nameLabel}
                    </Label>
                    <Input
                      id={`${v.key}-label`}
                      value={v.label}
                      maxLength={60}
                      placeholder={
                        kind === "gift"
                          ? "Ж: Жижиг хайрцаг"
                          : variants.length > 1
                            ? "Ж: 5ml"
                            : "Заавал биш"
                      }
                      aria-invalid={Boolean(labelErr)}
                      onChange={(e) => update(i, { label: e.target.value })}
                    />
                    {labelErr && (
                      <p className="text-destructive text-xs">{labelErr}</p>
                    )}
                  </div>
                )}
                <div
                  className={cn(
                    "space-y-1.5",
                    imaged && "@2xl:col-start-3 @2xl:row-start-1",
                  )}
                >
                  <Label htmlFor={`${v.key}-price`} className="@2xl:sr-only">
                    Зарах үнэ (₮)
                  </Label>
                  <Input
                    id={`${v.key}-price`}
                    inputMode="numeric"
                    autoComplete="off"
                    value={v.price}
                    aria-invalid={Boolean(priceErr)}
                    className="tabular-nums"
                    onChange={(e) => update(i, { price: e.target.value })}
                  />
                  {priceErr && (
                    <p className="text-destructive text-xs">{priceErr}</p>
                  )}
                </div>
                {gift && (
                  // Утсан дээр зураг/нэр/үнийн доор; десктопд нэр, үнийн доор.
                  <div className="col-span-2 space-y-1.5 @2xl:col-span-3 @2xl:col-start-2 @2xl:row-start-2">
                    <Label htmlFor={`${v.key}-size`} className="text-xs">
                      Хэмжээ, тохирох сав
                    </Label>
                    <Input
                      id={`${v.key}-size`}
                      value={v.sizeNote}
                      maxLength={300}
                      placeholder="Ж: 8×5×4см · 10ml-ийн 2 сав багтана"
                      onChange={(e) => update(i, { sizeNote: e.target.value })}
                    />
                  </div>
                )}
                <div
                  className={cn(
                    "col-span-2 space-y-1.5 @2xl:col-span-1",
                    imaged && "@2xl:col-start-4 @2xl:row-start-1",
                  )}
                >
                  <span className="text-sm font-medium @2xl:sr-only">
                    Үлдэгдэл
                  </span>
                  {stock ? (
                    <div className="flex min-h-10 items-center gap-2">
                      <span className="min-w-0 flex-1 text-sm whitespace-nowrap tabular-nums">
                        <span className="font-medium">{stock.onHand ?? 0}</span>{" "}
                        ширхэг
                        {!v.isActive && (
                          // Идэвхгүй мөрийг бүдгэрүүлэхийн оронд үгээр —
                          // opacity нь талбарыг засагдахгүй мэт харагдуулдаг.
                          <span className="text-muted-foreground block text-xs whitespace-normal">
                            Дэлгүүрт зарахгүй
                          </span>
                        )}
                        {stock.reserved > 0 && (
                          <span className="text-muted-foreground block text-xs">
                            {stock.reserved} нь захиалгад
                          </span>
                        )}
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setStockFor(stock)}
                      >
                        <PackagePlus className="size-4" aria-hidden />
                        Нөөц нөхөх
                      </Button>
                    </div>
                  ) : (
                    <p className="text-muted-foreground flex min-h-10 items-center text-sm tabular-nums">
                      {initialText(v)}
                    </p>
                  )}
                </div>
                <div
                  className={cn(
                    "col-span-2 flex min-h-10 items-center gap-1 @2xl:col-span-1 @2xl:justify-center",
                    imaged && "@2xl:col-start-5 @2xl:row-start-1",
                    // Шинэ шилний мөрөнд энд юу ч байхгүй — утсан дээр хоосон
                    // зай үлддэг байв.
                    bottle && !v.id && "@max-2xl:hidden",
                  )}
                >
                  {v.id ? (
                    <>
                      <label className="flex min-h-11 items-center gap-2 text-sm">
                        <Checkbox
                          checked={v.isActive}
                          onCheckedChange={(c) =>
                            update(i, { isActive: c === true })
                          }
                          aria-label="Дэлгүүрт зарна"
                        />
                        <span className="@2xl:sr-only">Дэлгүүрт зарна</span>
                      </label>
                      {!bottle && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={removing != null || variants.length === 1}
                          onClick={() => void remove(i)}
                          aria-label={`${v.label || "Хувилбар"} — хасах`}
                          className="text-muted-foreground hover:text-destructive ml-auto @2xl:ml-0 @2xl:size-9 @2xl:p-0"
                        >
                          <Trash2 className="size-4" />
                          <span className="@2xl:sr-only">Хасах</span>
                        </Button>
                      )}
                    </>
                  ) : bottle ? null : (
                    // Утсан дээр ганц ✕ мөр эзэлж утгагүй харагддаг байв —
                    // «Хасах» гэж бичсэн товч, баруун талд.
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={variants.length === 1}
                      onClick={() =>
                        onChange(variants.filter((_, j) => j !== i))
                      }
                      aria-label="Хувилбар хасах"
                      className="text-muted-foreground @max-2xl:ml-auto @2xl:size-9 @2xl:p-0"
                    >
                      <X className="size-4" />
                      <span className="@2xl:sr-only">Хасах</span>
                    </Button>
                  )}
                </div>
                {!v.id && (
                  <InitialStock
                    v={v}
                    costless={costless}
                    errors={errors}
                    prefix={`variants.${i}.initialPurchase`}
                    onChange={(p) => update(i, p)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {!bottle && (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            onChange([
              ...variants,
              {
                key: newKey(),
                label: "",
                price: "",
                isActive: true,
                sort: variants.length,
                sizeNote: "",
                imageUrl: "",
              },
            ])
          }
        >
          <Plus className="size-4" /> Хувилбар нэмэх
        </Button>
      )}
      {confirmDialog}
      {stockFor && (
        <ExtraStockDialog
          open
          onOpenChange={(o) => !o && setStockFor(null)}
          title={
            stockFor.label ? `${productName} — ${stockFor.label}` : productName
          }
          variant={stockFor}
          costless={costless}
        />
      )}
    </div>
  );
}

function initialText(v: DraftVariant) {
  const q = Number(v.initialQty?.replace(/[\s,]/g, ""));
  return v.initialQty?.trim() && Number.isInteger(q) && q > 0
    ? `${q} ширхэг`
    : "0 ширхэг";
}

/**
 * Шинэ мөрийн «Эхний нөөц»: ширхэг, нэгж авсан үнэ, авсан өдөр. Хоосон
 * орхивол нөөцгүй үүснэ — дараа нь «Нөөц нөхөх»-өөр нэмнэ.
 */
function InitialStock({
  v,
  costless,
  errors,
  prefix,
  onChange,
}: {
  v: DraftVariant;
  costless: boolean;
  errors: Record<string, string>;
  prefix: string;
  onChange: (patch: Partial<DraftVariant>) => void;
}) {
  const q = Number((v.initialQty ?? "").replace(/[\s,]/g, ""));
  const c = Number((v.initialUnitCost ?? "").replace(/[\s,]/g, ""));
  const total =
    v.initialQty?.trim() && v.initialUnitCost?.trim() && q > 0 && c >= 0
      ? q * c
      : null;
  const qtyErr = errors[`${prefix}.qty`];
  const costErr = errors[`${prefix}.unitCost`];
  const dayErr = errors[`${prefix}.purchasedOn`];

  return (
    <div className="bg-muted/40 col-span-full space-y-2 rounded-md p-3">
      <p className="text-xs">
        <span className="font-medium">Эхний нөөц</span>
        <span className="text-muted-foreground">
          {costless
            ? " — хэдэн ширхэг байгааг бичнэ. Өртөггүй. Хоосон орхивол дараа «Нөөц нөхөх»-өөр нэмнэ."
            : " — хадгалахад худалдан авалт болж тайланд орно. Хоосон орхивол дараа «Нөөц нөхөх»-өөр нэмнэ."}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-[7rem_9rem_minmax(0,12rem)_1fr] @2xl:items-start">
        <div className="space-y-1.5">
          <Label htmlFor={`${v.key}-iq`} className="text-xs">
            Ширхэг
          </Label>
          <Input
            id={`${v.key}-iq`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={v.initialQty ?? ""}
            aria-invalid={Boolean(qtyErr)}
            className="tabular-nums"
            onChange={(e) =>
              onChange(
                // Хоосон шил өртөггүй — үнэ/өдрийн талбар байхгүй, 0₮.
                costless
                  ? { initialQty: e.target.value, initialUnitCost: "0" }
                  : { initialQty: e.target.value },
              )
            }
          />
          {qtyErr && <p className="text-destructive text-xs">{qtyErr}</p>}
        </div>
        {!costless && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor={`${v.key}-ic`} className="text-xs">
                Нэгж авсан үнэ (₮)
              </Label>
              <Input
                id={`${v.key}-ic`}
                inputMode="numeric"
                autoComplete="off"
                value={v.initialUnitCost ?? ""}
                aria-invalid={Boolean(costErr)}
                className="tabular-nums"
                onChange={(e) => onChange({ initialUnitCost: e.target.value })}
              />
              {costErr && <p className="text-destructive text-xs">{costErr}</p>}
            </div>
            <div className="col-span-2 space-y-1.5 @2xl:col-span-1">
              <span className="text-xs font-medium">Авсан өдөр</span>
              <DatePicker
                value={v.initialPurchasedOn || ubToday()}
                onChange={(d) => onChange({ initialPurchasedOn: d })}
                clearable={false}
                aria-label="Авсан өдөр"
                {...purchaseDateBounds()}
              />
              {dayErr && <p className="text-destructive text-xs">{dayErr}</p>}
            </div>
            <p className="text-muted-foreground col-span-2 self-center text-xs tabular-nums @2xl:col-span-1 @2xl:pt-6">
              Нийт: {total == null ? "—" : formatPrice(total)}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
