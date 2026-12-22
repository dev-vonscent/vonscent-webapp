"use client";

import * as React from "react";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { prepareUpload } from "@/lib/storage/prepare-upload";
import { uploadErrorMessage, xhrUpload } from "@/lib/storage/upload-progress";
import { UploadProgress } from "@/features/admin/components/upload-progress";
import {
  DESIGN_IMAGE,
  DESIGN_IMAGE_ACCEPT,
  DESIGN_IMAGE_HINT,
  DESIGN_IMAGE_SIDE_HINT,
  designImageSizeError,
} from "../../design-image";
import type { CardSide } from "../../layout";

const SIDE_LABEL: Record<CardSide, string> = {
  front: "Нүүрний дэвсгэр зураг",
  back: "Ар талын (мэндчилгээ) дэвсгэр зураг",
};

/** Browser-т зургийн хэмжээ (EXIF эргэлттэй). Уншиж чадахгүй бол null. */
async function readSize(
  file: File,
): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap !== "function") return null;
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

/**
 * Загварын нүүр эсвэл ар талын дэвсгэр зураг — оруулах / солих / хасах.
 * Preview нь editor-ийн live карт (тухайн тал руу эргэнэ) + жижиг thumbnail.
 *
 * Browser урьдчилан шалгана (төрөл, хэмжээ, 1200:756 харьцаа), 2400px-ээс
 * том эсвэл 4MB-аас хүнд бол JPEG болгож багасгана; эцсийн шалгалт, тайралт
 * server дээр (`/api/admin/gift-card-designs/[id]/image?side=…`). Upload нь
 * санд бичихгүй — «Хадгалах» дарахад л `image_path` / `back_image_path`
 * солигдоно.
 */
export function GiftCardDesignImageField({
  designId,
  side,
  value,
  onChange,
  onFocusSide,
}: {
  designId: string;
  side: CardSide;
  value: string | null;
  onChange: (url: string | null) => void;
  /** Энэ талбартай ажиллахад editor-ийн preview-г тухайн тал руу эргүүлнэ. */
  onFocusSide?: (side: CardSide) => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [warning, setWarning] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setError(null);
    setWarning(null);
    if (!DESIGN_IMAGE.types.includes(file.type)) {
      setError("Зөвхөн JPG / PNG / WebP зураг.");
      return;
    }
    if (file.size > DESIGN_IMAGE.maxSourceBytes) {
      setError(
        `${Math.round(DESIGN_IMAGE.maxSourceBytes / 1024 / 1024)}MB-аас том байна.`,
      );
      return;
    }
    const size = await readSize(file);
    const sizeError = size
      ? designImageSizeError(size.width, size.height)
      : null;
    if (sizeError) {
      setError(sizeError);
      return;
    }
    // 2400px-ээс том эсвэл 4MB-аас хүнд бол JPEG болгож багасгана.
    const prepared = await prepareUpload(file, DESIGN_IMAGE.width);
    if (!prepared.ok) {
      setError(prepared.message);
      return;
    }
    setBusy(true);
    setProgress(0);
    try {
      const fd = new FormData();
      fd.append("file", prepared.file);
      const res = await xhrUpload<{
        url?: string;
        width?: number;
        height?: number;
        error?: string;
      }>({
        url: `/api/admin/gift-card-designs/${designId}/image?side=${side}`,
        body: fd,
        onProgress: (pct) => setProgress(pct < 100 ? pct : null),
      });
      const data = res.json;
      if (res.status < 200 || res.status >= 300 || !data?.url) {
        setError(uploadErrorMessage(res, "Зураг байршуулж чадсангүй"));
        return;
      }
      if (typeof data.width === "number" && data.width < DESIGN_IMAGE.width) {
        setWarning(
          `${data.width}×${data.height}px — ${DESIGN_IMAGE.width}×${DESIGN_IMAGE.height} зураг оруулбал «Зураг татах» (2x) илүү тод гарна.`,
        );
      }
      onChange(data.url);
    } catch {
      setError("Сүлжээний алдаа — дахин оролдоно уу.");
    } finally {
      setBusy(false);
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div
      className="space-y-1.5"
      onFocusCapture={() => onFocusSide?.(side)}
      onPointerDownCapture={() => onFocusSide?.(side)}
    >
      <div className="flex items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail, storage URL
          <img
            src={value}
            alt=""
            className="aspect-1200/756 w-20 shrink-0 rounded object-cover"
          />
        ) : (
          <span className="bg-secondary text-muted-foreground flex aspect-1200/756 w-20 shrink-0 items-center justify-center rounded text-[10px]">
            Зураггүй
          </span>
        )}
        <p className="text-sm font-medium">{SIDE_LABEL[side]}</p>
      </div>
      {busy ? (
        <UploadProgress pct={progress} className="items-start px-0" />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus className="size-4" aria-hidden="true" />
            {value ? "Зураг солих" : "Зураг оруулах"}
          </Button>
          {value && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setWarning(null);
                onChange(null);
              }}
              className="text-muted-foreground hover:text-destructive"
            >
              <X className="size-4" aria-hidden="true" />
              Хасах
            </Button>
          )}
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={DESIGN_IMAGE_ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      {error && <p className="text-destructive text-xs">{error}</p>}
      {warning && <p className="text-muted-foreground text-xs">{warning}</p>}
      <p className="text-muted-foreground text-xs">
        {DESIGN_IMAGE_SIDE_HINT[side]}
      </p>
      {side === "front" && (
        <p className="text-muted-foreground text-xs">
          {DESIGN_IMAGE_HINT} Файл{" "}
          {Math.round(DESIGN_IMAGE.maxSourceBytes / 1024 / 1024)}MB хүртэл.
        </p>
      )}
    </div>
  );
}
