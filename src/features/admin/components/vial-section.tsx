"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import type { Gender } from "@/db/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  BOTTLE_STYLE_LABEL,
  isAssignableBottleStyle,
  type AssignableBottleStyle,
  type BottleStyle,
} from "@/lib/constants";
import { defaultVialStyle } from "@/lib/vials";
import { BottleStylePicker } from "./bottle-style-picker";

/** "auto" = хүйсээр (`products.vial_style` null). */
export type VialChoice = AssignableBottleStyle | "auto";

/**
 * Засах хуудасны «Сав» (туг vial_inventory): декантыг аль саванд цутгах
 * (`products.vial_style`, савны тоон нөөц энэ өнгөөр хасагдана) ба галерейн
 * савны зураг — нэг сонголт. Өнгө сонгоход хоёулаа нэг хүсэлтээр солигдоно
 * (`PUT .../bottle-image` `{ vial, gallery }`), тиймээс хоорондоо зөрөхгүй.
 */
export function VialSection({
  initialVial,
  gender,
  galleryStyle,
  busy,
  onSave,
}: {
  initialVial: BottleStyle | null;
  gender: Gender;
  /** Галерейд одоо байгаа савны зураг (`currentBottleStyle`). */
  galleryStyle: BottleStyle | "unknown" | null;
  busy: boolean;
  onSave: (
    body: { vial: VialChoice; gallery: boolean },
    success: () => string,
  ) => Promise<boolean>;
}) {
  // Сонгох боломжгүй болсон өнгө (мөнгөлөг) → хүйсээр гэж харуулна.
  const [vial, setVial] = React.useState<VialChoice>(
    isAssignableBottleStyle(initialVial) ? initialVial : "auto",
  );
  const byGender = defaultVialStyle(gender);
  const effective = vial === "auto" ? byGender : vial;
  const inGallery = galleryStyle !== null;
  const mismatch = inGallery && galleryStyle !== effective;

  async function save(next: VialChoice, gallery: boolean, msg: string) {
    if (await onSave({ vial: next, gallery }, () => msg)) setVial(next);
  }

  function pick(style: BottleStyle | null) {
    if (!isAssignableBottleStyle(style) || style === effective) return;
    void save(
      style,
      inGallery,
      `Цутгах сав «${BOTTLE_STYLE_LABEL[style]}» боллоо.`,
    );
  }

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h3 className="text-sm font-medium">Сав</h3>
        <p className="text-muted-foreground text-xs">
          Декантыг аль саванд цутгах вэ. Савны тоон нөөц энэ өнгөөр хасагдаж,
          галерейн савны зураг ч мөн адил солигдоно.
        </p>
      </div>

      <BottleStylePicker
        label="Сав"
        includeNone={false}
        value={effective}
        onChange={pick}
        disabled={busy}
        captions={{ [byGender]: vial === "auto" ? "Хүйсээр" : undefined }}
      />

      <div className="flex items-center gap-2 pt-1">
        <Checkbox
          id="vial-gallery"
          checked={inGallery}
          disabled={busy}
          onCheckedChange={(c) =>
            void save(
              vial,
              c === true,
              c === true
                ? "Савны зураг галерейд нэмэгдлээ."
                : "Савны зураг галерейгаас хасагдлаа.",
            )
          }
        />
        <Label htmlFor="vial-gallery" className="text-sm font-normal">
          Галерейд савны зургийг харуулах
        </Label>
      </div>

      {mismatch && (
        <p className="text-warning flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <AlertTriangle className="size-3.5 shrink-0" />
          <span>
            Галерейн савны зураг (
            {galleryStyle === "unknown"
              ? "танигдаагүй"
              : BOTTLE_STYLE_LABEL[galleryStyle]}
            ) цутгах савтай таарахгүй байна.
          </span>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="text-warning h-auto p-0 text-xs"
            disabled={busy}
            onClick={() =>
              void save(vial, true, "Галерейн савны зураг тааруулагдлаа.")
            }
          >
            Тааруулах
          </Button>
        </p>
      )}
    </section>
  );
}
