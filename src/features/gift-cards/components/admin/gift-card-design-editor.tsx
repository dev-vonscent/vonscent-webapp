"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingButton } from "@/components/shared/loading-button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { mutateJson } from "@/features/admin/lib/mutate";
import { toast } from "@/lib/toast";
import { GiftCardFace, GiftCardMessageBackFace } from "../gift-card-face";
import { GiftCardSideToggle } from "../gift-card-sides";
import type { CardSide } from "../../layout";
import { GiftCardDesignImageField } from "./gift-card-design-image-field";
import { GiftCardSafeAreas } from "./gift-card-safe-areas";
import type { AdminGiftCardDesign } from "../../admin-api";

const HEX = /^#[0-9a-fA-F]{6}$/u;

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
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="border-border size-9 shrink-0 rounded-md border"
          style={{ backgroundColor: HEX.test(value) ? value : "transparent" }}
        />
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#0E1B3B"
          className="font-mono"
          maxLength={7}
        />
      </div>
    </div>
  );
}

/**
 * Нэг загварын засвар (gift-cards-plan §9.2): нүүр ба ар талын дэвсгэр зураг
 * (текстгүй, 1200×756 харьцаа), гарчиг, санал болгох мэндчилгээ, 3 өнгө.
 * Live preview (нүүр / мэндчилгээ toggle, safe area давхарлалт).
 */
export function GiftCardDesignEditor({ design }: { design: AdminGiftCardDesign }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const formId = React.useId();
  const [v, setV] = React.useState(design);
  const [showSafe, setShowSafe] = React.useState(false);
  const [side, setSide] = React.useState<CardSide>("front");
  const set = <K extends keyof AdminGiftCardDesign>(k: K, value: AdminGiftCardDesign[K]) =>
    setV((prev) => ({ ...prev, [k]: value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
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
        bgColor: v.bgColor,
        textColor: v.textColor,
        mutedColor: v.mutedColor,
        // Өргөлт нь зураггүй загварын тойрогт л харагдана — UI-гаас хассан,
        // хадгалсан утга нь хэвээр явна.
        accentColor: v.accentColor || null,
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

  return (
    <>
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
          <LoadingButton type="submit" form={formId} loading={pending} className="w-full">
            Хадгалах
          </LoadingButton>
        }
      >
        <form id={formId} onSubmit={save} className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3 md:order-2">
            <div className="relative">
              {side === "front" ? (
                <GiftCardFace design={v} text={{ amount: 1000000 }} />
              ) : (
                <GiftCardMessageBackFace design={v} text={SAMPLE_BACK} />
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
              <Label htmlFor="d-heading">Карт дээрх гарчиг</Label>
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
            <div className="grid grid-cols-2 gap-3">
              <ColorField id="d-bg" label="Ар талын өнгө" value={v.bgColor} onChange={(c) => set("bgColor", c)} />
              <ColorField id="d-text" label="Үндсэн текст" value={v.textColor} onChange={(c) => set("textColor", c)} />
              <ColorField id="d-muted" label="Бүдэг текст" value={v.mutedColor} onChange={(c) => set("mutedColor", c)} />
            </div>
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
