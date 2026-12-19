"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingButton } from "@/components/shared/loading-button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { mutateJson } from "@/features/admin/lib/mutate";
import { toast } from "@/lib/toast";
import { GiftCardFace, GiftCardMessageBackFace } from "../gift-card-face";
import { GiftCardSideToggle } from "../gift-card-sides";
import {
  CARD_SIDES,
  HEX_COLOR,
  OVERLAY_COLOR_KEYS,
  OVERLAY_COLOR_LABELS,
  resolveOverlayColors,
  type CardSide,
  type OverlayColors,
} from "../../layout";
import { GiftCardDesignImageField } from "./gift-card-design-image-field";
import { GiftCardSafeAreas } from "./gift-card-safe-areas";
import type { AdminGiftCardDesign } from "../../admin-api";

/**
 * Ар талын preview-ийн жишээ текст — урт монгол мэндчилгээ (120 тэмдэгт
 * орчим) ч safe area-д багтаж байгааг харуулна.
 */
const SAMPLE_BACK = {
  amount: 1000000,
  recipientName: "Сарантуяа",
  message:
    "Төрсөн өдрийн баяр хүргэе! Шинэ насандаа эрүүл энх, аз жаргалтай байж, өөрт тохирох гайхалтай үнэрээ олоорой.",
  fromName: "Болормаа",
};

function ColorField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const valid = HEX_COLOR.test(value);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} — өнгө сонгох`}
          value={valid ? value.toLowerCase() : "#000000"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="border-border size-9 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5"
        />
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder="#FFFFFF"
          className="font-mono"
          maxLength={7}
          aria-invalid={!valid || undefined}
        />
      </div>
    </div>
  );
}

/**
 * Нэг загварын засвар (gift-cards-plan §9.2): нүүр ба ар талын дэвсгэр зураг
 * (текстгүй, 1200×756 харьцаа), гарчиг (карт дээр зурагдахгүй — мэдээлэл),
 * санал болгох мэндчилгээ, кодоор давхарлах элемент бүрийн өнгө (тал
 * тусдаа). Дэвсгэр өнгө сонгохгүй — зурагтай талд зураг дэвсгэр, зураггүй
 * хуучин загвар `bg_color`-оо хэвээр ашиглана. Live preview (нүүр /
 * мэндчилгээ toggle, safe area давхарлалт).
 */
export function GiftCardDesignEditor({ design }: { design: AdminGiftCardDesign }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const formId = React.useId();
  const [v, setV] = React.useState(design);
  const [showSafe, setShowSafe] = React.useState(false);
  const [side, setSide] = React.useState<CardSide>("front");
  const [confirm, confirmDialog] = useConfirm();
  const set = <K extends keyof AdminGiftCardDesign>(k: K, value: AdminGiftCardDesign[K]) =>
    setV((prev) => ({ ...prev, [k]: value }));
  // Элемент бүрийн өнгө — тохируулаагүй нь хуучин fallback-аар эхэлнэ.
  const [colors, setColors] = React.useState<OverlayColors>(() =>
    resolveOverlayColors(design),
  );
  const setColor = (s: CardSide, key: string, value: string) =>
    setColors((prev) => ({ ...prev, [s]: { ...prev[s], [key]: value } }));
  const invalidColor = CARD_SIDES.some((s) =>
    Object.values(colors[s]).some((c) => !HEX_COLOR.test(c)),
  );
  // Preview: хадгалаагүй өнгө шууд харагдана (нүүр/ар тус тусдаа).
  const preview = { ...v, overlayColors: colors };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (invalidColor) {
      toast.error("Өнгийг #RRGGBB хэлбэрээр бичнэ үү.");
      return;
    }
    setPending(true);
    const ok = await mutateJson(
      `/api/admin/gift-card-designs/${design.id}`,
      "PATCH",
      {
        title: v.title,
        heading: v.heading,
        defaultMessage: v.defaultMessage ?? "",
        imageUrl: v.imageUrl,
        backImageUrl: v.backImageUrl,
        // bg/text/muted/accent-ийг илгээхгүй — сан дээрх утга хэвээр
        // (зураггүй загварын fallback). Overlay өнгө тал бүрээр.
        overlayColors: colors,
        sortOrder: v.sortOrder,
        isActive: v.isActive,
      },
      "Хадгалж чадсангүй",
    );
    setPending(false);
    if (ok) {
      toast.success("Загвар хадгалагдлаа.");
      setOpen(false);
      router.refresh();
    }
  }

  async function remove() {
    let deleted = false;
    await confirm({
      title: `«${design.title}» загварыг устгах уу?`,
      description:
        "Загвар болон түүний дэвсгэр зургууд бүрмөсөн устна. Энэ загвараар карт үүссэн бол устгах боломжгүй — оронд нь нууна уу.",
      confirmLabel: "Устгах",
      destructive: true,
      confirmText: "Устга",
      action: async () => {
        deleted = await mutateJson(
          `/api/admin/gift-card-designs/${design.id}`,
          "DELETE",
          {},
          "Устгаж чадсангүй",
        );
      },
    });
    if (deleted) {
      toast.success("Загвар устгагдлаа.");
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <>
      {confirmDialog}
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <Pencil className="size-4" aria-hidden="true" /> Засах
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={`Загвар: ${design.title}`}
        className="md:max-w-3xl"
        // Товч доор тайрагдахгүй: зөвхөн дунд хэсэг гүйнэ.
        footer={
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              onClick={remove}
              disabled={pending}
              aria-label="Загвар устгах"
            >
              <Trash2 className="size-4" aria-hidden="true" /> Устгах
            </Button>
            <LoadingButton type="submit" form={formId} loading={pending} className="flex-1">
              Хадгалах
            </LoadingButton>
          </div>
        }
      >
        <form id={formId} onSubmit={save} className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3 md:order-2">
            <div className="relative">
              {side === "front" ? (
                <GiftCardFace design={preview} text={{ amount: 1000000 }} />
              ) : (
                <GiftCardMessageBackFace design={preview} text={SAMPLE_BACK} />
              )}
              {showSafe && <GiftCardSafeAreas side={side} />}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <GiftCardSideToggle side={side} onChange={setSide} />
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={showSafe}
                  onCheckedChange={(c) => setShowSafe(c === true)}
                />
                Хоосон үлдээх хэсэг
              </label>
            </div>
            <GiftCardDesignImageField
              designId={design.id}
              side="front"
              value={v.imageUrl}
              onChange={(url) => set("imageUrl", url)}
              onFocusSide={setSide}
            />
            <GiftCardDesignImageField
              designId={design.id}
              side="back"
              value={v.backImageUrl}
              onChange={(url) => set("backImageUrl", url)}
              onFocusSide={setSide}
            />
          </div>
          <div className="space-y-3 md:order-1">
            <div className="space-y-1.5">
              <Label htmlFor="d-title">Нэр (сонголтод)</Label>
              <Input id="d-title" value={v.title} maxLength={40} onChange={(e) => set("title", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="d-heading">Гарчиг (мэдээлэл, карт дээр гарахгүй)</Label>
              <Input id="d-heading" value={v.heading} maxLength={60} onChange={(e) => set("heading", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="d-message">Санал болгох мэндчилгээ</Label>
              <textarea
                id="d-message"
                rows={3}
                maxLength={120}
                value={v.defaultMessage ?? ""}
                onChange={(e) => set("defaultMessage", e.target.value)}
                className="bg-secondary field-edge flex w-full resize-none rounded-md px-3 py-2 text-base md:text-sm"
              />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                {side === "front" ? "Нүүрний" : "Арын"} бичгийн өнгө
              </legend>
              <p className="text-muted-foreground text-xs">
                Нүүр, ар тусдаа — дээрх «Нүүр / Мэндчилгээ»-ээр солино.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {OVERLAY_COLOR_KEYS[side].map((key) => (
                  <ColorField
                    key={`${side}-${key}`}
                    id={`d-color-${side}-${key}`}
                    label={(OVERLAY_COLOR_LABELS[side] as Record<string, string>)[key]}
                    value={(colors[side] as Record<string, string>)[key]}
                    onChange={(c) => setColor(side, key, c)}
                  />
                ))}
              </div>
            </fieldset>
            <div className="flex items-center gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="d-sort">Дараалал</Label>
                <Input
                  id="d-sort"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  className="w-24"
                  aria-describedby="d-sort-hint"
                  value={v.sortOrder}
                  onChange={(e) => set("sortOrder", Number(e.target.value) || 0)}
                />
                <p id="d-sort-hint" className="text-muted-foreground text-xs">
                  1 = хамгийн эхэнд
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={v.isActive}
                  onCheckedChange={(c) => set("isActive", c === true)}
                />
                Хэрэглэгчид харагдана
              </label>
            </div>
          </div>
        </form>
      </ResponsiveDialog>
    </>
  );
}
