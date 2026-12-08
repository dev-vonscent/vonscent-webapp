"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ImageOff, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { LoadingButton } from "@/components/shared/loading-button";
import { EmptyState } from "@/components/shared/empty-state";
import { TextAutocomplete } from "@/components/shared/text-autocomplete";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { adminFetch } from "@/features/admin/lib/mutate";
import {
  CopyNotePromptButton,
  NoteImageUploadButton,
} from "@/features/notes/components/note-image-actions";
import { notePromptFor } from "@/lib/notes/prompt";
import { toast } from "@/lib/toast";

export interface ManagedNote {
  id: string;
  name: string;
  name_en: string;
  visual: string;
  image_url: string | null;
  usage: number;
}

/**
 * Админ → Нотууд (0208, туг `note_images`): нотын зураг солих, нэр
 * солих/нэгтгэх.
 *
 * Шинэ нот ховор тул AI үүсгэлт, батлах алхам, төлөвийн шүүлт байхгүй: админ
 * prompt-ийг хуулж өөрөө зураг үүсгээд, шалгасан зургаа оруулна — шууд
 * дэлгүүрт гарна. Шинэ нот бараа хадгалах үед «Нот шалгах»-аас нэмэгдэнэ
 * (зураггүй бол бараа хадгалагдахгүй).
 */
export function NoteManager({ notes }: { notes: ManagedNote[] }) {
  const [query, setQuery] = React.useState("");
  // id-аар хадгална: router.refresh()-ийн дараа dialog шинэ өгөгдлийг харуулна
  // (нэгтгэлээр устсан бол өөрөө хаагдана).
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const editing = notes.find((n) => n.id === editingId) ?? null;

  const q = query.trim().toLowerCase();
  const shown = notes.filter(
    (n) =>
      !q ||
      n.name.toLowerCase().includes(q) ||
      n.name_en.toLowerCase().includes(q),
  );

  return (
    <div className="space-y-4">
      <Input
        type="search"
        aria-label="Нот хайх"
        placeholder="Нот хайх (монгол, англи)"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="sm:max-w-72"
      />

      {shown.length === 0 ? (
        <EmptyState
          surface="card"
          icon={ImageOff}
          title={q ? "Хайлтад тохирох нот алга" : "Нот алга"}
        />
      ) : (
        // Mobile-д 3 багана: 270 нотыг гүйлгэж харахад карт жижиг байх ёстой.
        <ul className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-7">
          {shown.map((n) => (
            <NoteCard key={n.id} note={n} onEdit={() => setEditingId(n.id)} />
          ))}
        </ul>
      )}

      <NoteEditDialog
        note={editing}
        names={notes.map((n) => n.name)}
        onClose={() => setEditingId(null)}
      />
    </div>
  );
}

function NoteCard({ note, onEdit }: { note: ManagedNote; onEdit: () => void }) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        aria-label={`${note.name} — засах`}
        onClick={onEdit}
        className="group block w-full text-left"
      >
        <span className="bg-muted relative block aspect-square w-full overflow-hidden rounded-lg">
          {note.image_url ? (
            <Image
              src={note.image_url}
              alt=""
              fill
              sizes="(min-width: 1280px) 14vw, (min-width: 768px) 20vw, 33vw"
              className="object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none"
            />
          ) : (
            <span className="text-muted-foreground flex h-full flex-col items-center justify-center gap-1">
              <span className="text-xl font-semibold">
                {note.name.charAt(0)}
              </span>
              <span className="text-[11px]">Зураггүй</span>
            </span>
          )}
        </span>
        <span
          className="mt-1.5 block truncate text-sm font-medium"
          title={note.name}
        >
          {note.name}
        </span>
        <span
          className="text-muted-foreground block truncate text-xs"
          title={note.name_en || undefined}
        >
          {note.name_en || "Англи нэргүй"} · {note.usage}
        </span>
      </button>
    </li>
  );
}

function NoteEditDialog({
  note,
  names,
  onClose,
}: {
  note: ManagedNote | null;
  names: string[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [rename, setRename] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [confirm, confirmDialog] = useConfirm();

  React.useEffect(() => {
    if (!note) return;
    setRename("");
  }, [note]);

  if (!note) return null;
  // Аль нэг үгийн эхлэлээр шүүнэ: «Ам» → Амбра, Ягаан амтат…; «Бергамот»,
  // «Заамар» гэх мэт дундаасаа таарсан нь санал болгоход төөрөгдүүлдэг.
  const q = rename.trim().toLowerCase();
  const renameOptions = names.filter(
    (n) =>
      n !== note.name &&
      (!q ||
        n.toLowerCase().startsWith(q) ||
        n
          .toLowerCase()
          .split(/[\s-]+/)
          .some((w) => w.startsWith(q))),
  );
  const target = rename.trim();
  const merges =
    target !== "" && target !== note.name && names.includes(target);

  async function doRename() {
    if (!note || !target || target === note.name) return;
    // Нэгтгэл буцаагдахгүй (энэ нот устана) — дахин асууна.
    if (
      merges &&
      !(await confirm({
        title: `«${note.name}»-ийг «${target}» руу нэгтгэх үү?`,
        description: `${note.usage} барааны нот «${target}» болж, «${note.name}» толь дээрээс устана. Буцаах боломжгүй.`,
        confirmLabel: "Нэгтгэх",
        destructive: true,
      }))
    )
      return;
    setSaving(true);
    const res = await adminFetch<{ products: number }>(
      "/api/admin/notes/rename",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: note.name, to: target }),
      },
    );
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error, "Нэр сольж чадсангүй");
      return;
    }
    toast.success(
      `«${note.name}» → «${target}» (${res.data?.products ?? 0} бараа).`,
    );
    onClose();
    router.refresh();
  }

  async function doDelete() {
    if (!note || note.usage > 0) return;
    if (
      !(await confirm({
        title: `«${note.name}»-ийг устгах уу?`,
        description:
          "Аль ч бараанд ороогүй тул нот зурагтайгаа хамт толь дээрээс устна.",
        confirmLabel: "Устгах",
        destructive: true,
      }))
    )
      return;
    setDeleting(true);
    const res = await adminFetch("/api/admin/notes/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: note.name }),
    });
    setDeleting(false);
    if (!res.ok) {
      toast.error(
        res.error.includes("NOTE_IN_USE")
          ? "Энэ нот бараанд орсон байна — өөр нот руу нэгтгэнэ үү."
          : res.error,
        "Устгаж чадсангүй",
      );
      router.refresh();
      return;
    }
    toast.success(`«${note.name}» устлаа.`);
    onClose();
    router.refresh();
  }

  return (
    <ResponsiveDialog
      open={note !== null}
      onOpenChange={(o) => !o && onClose()}
      title={note.name}
      description={`${note.usage} бараанд орсон${note.name_en ? ` · ${note.name_en}` : ""}`}
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-4">
          <div className="bg-muted relative size-28 overflow-hidden rounded-full">
            {note.image_url ? (
              <Image
                src={note.image_url}
                alt=""
                fill
                sizes="112px"
                className="object-cover"
              />
            ) : (
              <span className="text-muted-foreground flex h-full items-center justify-center text-3xl font-semibold">
                {note.name.charAt(0)}
              </span>
            )}
          </div>
          <div className="grid w-full grid-cols-2 gap-2">
            <NoteImageUploadButton
              name={note.name}
              hasImage={Boolean(note.image_url)}
              onDone={() => router.refresh()}
            />
            <CopyNotePromptButton
              prompt={notePromptFor(note.name, note.name_en, note.visual)}
            />
          </div>
          <p className="text-muted-foreground text-center text-xs">
            Prompt-ийг ChatGPT-д буулгаж зураг үүсгээд, шалгасан зургаа оруулна.
            Дугуйгаар тайрагдах тул гол зүйл нь төвдөө байвал зохино.
          </p>
        </div>

        {/* Тусдаа самбар: нэр солих нь бүх бараанд нөлөөлдөг өөр төрлийн
            үйлдэл (сайт хүрээгүй тул border-t тусгаарлалт харагддаггүй). */}
        <div className="bg-secondary/60 space-y-2 rounded-xl p-4">
          <Label htmlFor="note-rename">Нэр солих / өөр нот руу нэгтгэх</Label>
          <TextAutocomplete
            id="note-rename"
            items={renameOptions}
            value={rename}
            placeholder="Шинэ нэр эсвэл байгаа нот"
            onValueChange={setRename}
            className="bg-background"
          />
          <p className="text-muted-foreground text-xs">
            {merges
              ? `«${target}» толь дээр байгаа тул нэгтгэнэ: ${note.usage} барааны «${note.name}» нь «${target}» болж, энэ нот устана.`
              : `${note.usage} барааны нотын нэр хамт солигдоно.`}
          </p>
          <LoadingButton
            variant={merges ? "destructive" : "secondary"}
            className={merges ? undefined : "bg-background"}
            loading={saving}
            disabled={!target || target === note.name || saving}
            onClick={() => void doRename()}
          >
            {merges ? "Нэгтгэх" : "Нэр солих"}
          </LoadingButton>
        </div>

        {/* Зөвхөн аль ч бараанд ороогүй нотод — бараанд орсныг нэгтгэнэ. */}
        {note.usage === 0 && (
          <LoadingButton
            variant="ghost"
            className="text-destructive hover:text-destructive w-full"
            loading={deleting}
            disabled={deleting || saving}
            onClick={() => void doDelete()}
          >
            <Trash2 className="size-4" />
            Нотыг устгах
          </LoadingButton>
        )}
      </div>
      {confirmDialog}
    </ResponsiveDialog>
  );
}
