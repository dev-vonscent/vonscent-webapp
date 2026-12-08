"use client";

import * as React from "react";
import { Copy, ImageUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { adminFetch } from "@/features/admin/lib/mutate";
import { prepareUpload } from "@/lib/storage/prepare-upload";
import { buildNotePrompt } from "@/lib/notes/prompt";
import { toast } from "@/lib/toast";

/**
 * Нотын зургийн хоёр үйлдэл (0208, туг `note_images`) — «Нот шалгах» болон
 * «Нотууд» хуудасны dialog хоёуланд.
 *
 * Шинэ нот ховор тул AI-г сайт дуудахгүй: админ prompt-ийг хуулж ChatGPT г.м.
 * дээр зураг үүсгээд, шалгасан зургаа оруулна. Сервер 320px webp болгоно.
 */

/** Зураг үүсгэх prompt-ийг clipboard руу хуулна. */
export function CopyNotePromptButton({
  subject,
  size = "sm",
}: {
  /** Англиар: юуг зурах (`noteSubject`). Хоосон бол товч идэвхгүй. */
  subject: string;
  size?: "sm" | "default";
}) {
  return (
    <Button
      type="button"
      size={size}
      variant="secondary"
      disabled={!subject}
      title={subject ? undefined : "Эхлээд англи нэрийг бөглөнө үү"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(buildNotePrompt(subject));
          toast.success(
            "Prompt хуулагдлаа — ChatGPT-д буулгаж зураг үүсгэнэ үү.",
          );
        } catch {
          toast.error(
            "Хуулж чадсангүй",
            "Хөтчийн clipboard-ын эрх хаалттай байна.",
          );
        }
      }}
    >
      <Copy aria-hidden className="size-4 max-[400px]:hidden" />
      Prompt хуулах
    </Button>
  );
}

/** Нотын зургийг оруулах / солих. Амжилттай бол `onDone(url)`. */
export function NoteImageUploadButton({
  name,
  hasImage,
  onDone,
  size = "sm",
}: {
  name: string;
  hasImage: boolean;
  onDone: (url: string) => void;
  size?: "sm" | "default";
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  async function upload(file: File) {
    const prepared = await prepareUpload(file, 1024);
    if (!prepared.ok) {
      toast.error(prepared.message, "Зураг оруулж чадсангүй");
      return;
    }
    setBusy(true);
    const fd = new FormData();
    fd.append("name", name);
    fd.append("file", prepared.file);
    const res = await adminFetch<{ url: string }>("/api/admin/notes/image", {
      method: "POST",
      body: fd,
    });
    setBusy(false);
    if (!res.ok || !res.data?.url) {
      toast.error(
        res.ok ? "Хариу ирсэнгүй" : res.error,
        "Зураг оруулж чадсангүй",
      );
      return;
    }
    toast.success(`«${name}»-ийн зураг хадгалагдлаа.`);
    onDone(res.data.url);
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
      <LoadingButton
        type="button"
        size={size}
        variant={hasImage ? "secondary" : "default"}
        loading={busy}
        onClick={() => inputRef.current?.click()}
      >
        <ImageUp aria-hidden className="size-4 max-[400px]:hidden" />
        {hasImage ? "Зураг солих" : "Зураг оруулах"}
      </LoadingButton>
    </>
  );
}
