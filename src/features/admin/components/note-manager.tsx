"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Check, ImageOff, Pencil, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { LoadingButton } from "@/components/shared/loading-button";
import { EmptyState } from "@/components/shared/empty-state";
import { TextAutocomplete } from "@/components/shared/text-autocomplete";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { adminFetch } from "@/features/admin/lib/mutate";
import { NOTE_GRID_CELLS } from "@/lib/constants";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type Status = "none" | "pending" | "approved" | "rejected";

export interface ManagedNote {
  id: string;
  name: string;
  name_en: string;
  visual: string;
  image_url: string | null;
  image_status: Status;
  usage: number;
}

const STATUS_LABEL: Record<Status, string> = {
  pending: "Хүлээгдэж буй",
  none: "Зураггүй",
  rejected: "Татгалзсан",
  approved: "Батлагдсан",
};
const TABS: (Status | "all")[] = [
  "pending",
  "none",
  "rejected",
  "approved",
  "all",
];

/**
 * Админ → Нотууд (0208, туг `note_images`). AI-аар үүссэн нотын зургийг
 * шалгаж батлах (батлагдсан нь л дэлгүүрт гарна), дахин үүсгэх, англи
 * нэр/дүрслэл засах, нэр солих/нэгтгэх.
 *
 * Олон нотыг нэг дор: карт сонгоод доод самбараас «Батлах» — 270 нотыг нэг
 * нэгээр батлах нь бодит бус. Зураг үүсгэх нь нэг AI дуудлагад 9 нот (тор).
 */
export function NoteManager({
  notes,
  imageGenEnabled,
}: {
  notes: ManagedNote[];
  imageGenEnabled: boolean;
}) {
  const router = useRouter();
  const counts = React.useMemo(() => {
    const c: Record<Status | "all", number> = {
      all: notes.length,
      none: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    for (const n of notes) c[n.image_status]++;
    return c;
  }, [notes]);
  const [tab, setTab] = React.useState<Status | "all">(
    counts.pending ? "pending" : counts.none ? "none" : "all",
  );
  const [query, setQuery] = React.useState("");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState<
    null | "approve" | "reject" | "generate"
  >(null);
  // id-аар хадгална: router.refresh()-ийн дараа dialog шинэ өгөгдлийг харуулна
  // (нэгтгэлээр устсан бол өөрөө хаагдана).
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const editing = notes.find((n) => n.id === editingId) ?? null;

  const q = query.trim().toLowerCase();
  const shown = notes.filter(
    (n) =>
      (tab === "all" || n.image_status === tab) &&
      (!q ||
        n.name.toLowerCase().includes(q) ||
        n.name_en.toLowerCase().includes(q)),
  );
  const selectedNotes = notes.filter((n) => selected.has(n.id));
  const allShownSelected =
    shown.length > 0 && shown.every((n) => selected.has(n.id));

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllShown() {
    setSelected((s) => {
      const next = new Set(s);
      for (const n of shown) {
        if (allShownSelected) next.delete(n.id);
        else next.add(n.id);
      }
      return next;
    });
  }

  async function review(status: "approved" | "rejected") {
    const ids = selectedNotes.filter((n) => n.image_url).map((n) => n.id);
    if (ids.length === 0) {
      toast.error("Сонгосон нотуудад зураг алга.");
      return;
    }
    setBusy(status === "approved" ? "approve" : "reject");
    const res = await adminFetch<{ count: number }>("/api/admin/notes/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, status }),
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error, "Хадгалж чадсангүй");
      return;
    }
    toast.success(
      `${res.data?.count ?? ids.length} нотын зураг ${status === "approved" ? "батлагдлаа" : "татгалзагдлаа"}.`,
    );
    setSelected(new Set());
    router.refresh();
  }

  async function generate(ids: string[]) {
    setBusy("generate");
    const res = await adminFetch<{
      done: string[];
      failed: { name: string; error: string }[];
    }>("/api/admin/notes/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    setBusy(null);
    if (!res.ok || !res.data) {
      toast.error(
        res.ok ? "Хариу ирсэнгүй" : res.error,
        "Зураг үүсгэж чадсангүй",
      );
      return;
    }
    const { done, failed } = res.data;
    if (done.length)
      toast.success(`${done.length} нотын зураг үүслээ — шалгаад батална уу.`);
    if (failed.length)
      toast.error(
        failed.map((f) => `${f.name}: ${f.error}`).join("\n"),
        `${failed.length} нот үүссэнгүй`,
      );
    setSelected(new Set());
    if (done.length) setTab("pending");
    router.refresh();
  }

  const withoutImage = notes.filter(
    (n) => n.image_status === "none" && n.usage > 0,
  );

  return (
    <div className="space-y-4">
      {imageGenEnabled && withoutImage.length > 0 && (
        <div className="bg-muted/40 flex flex-col gap-3 rounded-lg p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            {withoutImage.length} нот зураггүй. Нэг удаад {NOTE_GRID_CELLS}{" "}
            нотын зураг нэг AI дуудлагаар үүснэ (30–60 секунд).
          </p>
          <LoadingButton
            loading={busy === "generate"}
            disabled={busy !== null}
            size="sm"
            className="shrink-0"
            onClick={() =>
              void generate(
                withoutImage.slice(0, NOTE_GRID_CELLS).map((n) => n.id),
              )
            }
          >
            <Sparkles aria-hidden className="size-4" />
            {Math.min(NOTE_GRID_CELLS, withoutImage.length)} нотын зураг үүсгэх
          </LoadingButton>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Төлөвөөр шүүх"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0"
        >
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t);
                // Өөр tab-д харагдахгүй сонголт үйлдэлд санамсаргүй орохгүй.
                setSelected(new Set());
              }}
              className={cn(
                "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm",
                tab === t
                  ? "bg-cta text-cta-foreground border-transparent"
                  : "bg-background hover:bg-muted",
              )}
            >
              {t === "all" ? "Бүгд" : STATUS_LABEL[t]}
              <span className="tabular-nums opacity-70">{counts[t]}</span>
            </button>
          ))}
        </div>
        <Input
          type="search"
          aria-label="Нот хайх"
          placeholder="Нот хайх (монгол, англи)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="sm:max-w-64"
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          surface="card"
          icon={ImageOff}
          title={q ? "Хайлтад тохирох нот алга" : "Энэ төлөвт нот алга"}
        />
      ) : (
        <>
          <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={allShownSelected}
              onCheckedChange={toggleAllShown}
            />
            Харагдаж буй {shown.length} нотыг сонгох
          </label>
          {/* Mobile-д 3 багана: 270 нотыг гүйлгэж шалгахад карт жижиг байх ёстой
              (critique — 2 баганатай үед дэлгэцэнд 4 л нот багтдаг байв). */}
          <ul className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-7">
            {shown.map((n) => (
              <NoteCard
                key={n.id}
                note={n}
                showStatus={tab === "all"}
                selected={selected.has(n.id)}
                onToggle={() => toggle(n.id)}
                onEdit={() => setEditingId(n.id)}
              />
            ))}
          </ul>
        </>
      )}

      {selected.size > 0 && (
        // sticky (fixed биш): sidebar-ийн өргөн (нугалсан/дэлгэсэн) өөрчлөгддөг
        // тул контентын баганад наалдана.
        <div className="bg-background/95 supports-backdrop-filter:bg-background/80 sticky bottom-0 z-30 -mx-4 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:mx-0 sm:rounded-lg sm:border sm:shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center justify-between gap-2 sm:mr-auto">
              <p className="text-sm font-medium tabular-nums">
                {selected.size} сонгосон
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelected(new Set())}
                disabled={busy !== null}
              >
                Болих
              </Button>
            </div>
            <div
              className={cn(
                "grid gap-2 sm:flex",
                imageGenEnabled ? "grid-cols-3" : "grid-cols-2",
              )}
            >
              {imageGenEnabled && (
                <LoadingButton
                  variant="outline"
                  size="sm"
                  loading={busy === "generate"}
                  disabled={busy !== null || selected.size > NOTE_GRID_CELLS}
                  onClick={() => void generate([...selected])}
                >
                  <Sparkles aria-hidden className="size-4" />
                  Үүсгэх
                </LoadingButton>
              )}
              <LoadingButton
                variant="outline"
                size="sm"
                loading={busy === "reject"}
                disabled={busy !== null}
                onClick={() => void review("rejected")}
              >
                <X aria-hidden className="size-4" />
                Татгалзах
              </LoadingButton>
              <LoadingButton
                size="sm"
                loading={busy === "approve"}
                disabled={busy !== null}
                onClick={() => void review("approved")}
              >
                <Check aria-hidden className="size-4" />
                Батлах
              </LoadingButton>
            </div>
          </div>
          {selected.size > NOTE_GRID_CELLS && imageGenEnabled && (
            <p className="text-muted-foreground mt-1 text-xs">
              Зураг үүсгэхэд {NOTE_GRID_CELLS} хүртэл нот сонгоно.
            </p>
          )}
        </div>
      )}

      <NoteEditDialog
        note={editing}
        names={notes.map((n) => n.name)}
        imageGenEnabled={imageGenEnabled}
        busy={busy === "generate"}
        onClose={() => setEditingId(null)}
        onGenerate={(id) => void generate([id]).then(() => setEditingId(null))}
      />
    </div>
  );
}

function NoteCard({
  note,
  showStatus,
  selected,
  onToggle,
  onEdit,
}: {
  note: ManagedNote;
  /** «Бүгд» табд л — бусад табд төлөв нь табаасаа ойлгогдоно. */
  showStatus: boolean;
  selected: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  return (
    <li className="relative min-w-0">
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${note.name} — сонгох`}
        onClick={onToggle}
        className={cn(
          "bg-muted ring-offset-background relative block aspect-square w-full overflow-hidden rounded-lg",
          selected && "ring-primary ring-2 ring-offset-2",
        )}
      >
        {note.image_url ? (
          <Image
            src={note.image_url}
            alt=""
            fill
            sizes="(min-width: 1280px) 14vw, (min-width: 768px) 20vw, 33vw"
            className="object-cover"
          />
        ) : (
          <span className="text-muted-foreground flex h-full items-center justify-center text-xl font-semibold">
            {note.name.charAt(0)}
          </span>
        )}
        <span
          aria-hidden
          className={cn(
            "absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded-full",
            selected
              ? "bg-primary text-primary-foreground"
              : "bg-background/80",
          )}
        >
          {selected && <Check className="size-3.5" />}
        </span>
        {showStatus && (
          <span className="bg-background/85 absolute bottom-1.5 left-1.5 rounded px-1.5 py-0.5 text-[11px] leading-tight">
            {STATUS_LABEL[note.image_status]}
          </span>
        )}
      </button>
      {/* 40px дарах талбай, харагдах дугуй нь 32px. */}
      <button
        type="button"
        aria-label={`${note.name} — засах`}
        onClick={onEdit}
        className="group absolute top-0 right-0 flex size-10 items-center justify-center"
      >
        <span className="bg-background/85 group-hover:bg-background flex size-8 items-center justify-center rounded-full">
          <Pencil aria-hidden className="size-3.5" />
        </span>
      </button>
      <p className="mt-1.5 truncate text-sm font-medium" title={note.name}>
        {note.name}
      </p>
      <p
        className="text-muted-foreground truncate text-xs"
        title={note.name_en || undefined}
      >
        {note.name_en || "Англи нэргүй"} · {note.usage}
      </p>
    </li>
  );
}

function NoteEditDialog({
  note,
  names,
  imageGenEnabled,
  busy,
  onClose,
  onGenerate,
}: {
  note: ManagedNote | null;
  names: string[];
  imageGenEnabled: boolean;
  busy: boolean;
  onClose: () => void;
  onGenerate: (id: string) => void;
}) {
  const router = useRouter();
  const [nameEn, setNameEn] = React.useState("");
  const [visual, setVisual] = React.useState("");
  const [rename, setRename] = React.useState("");
  const [saving, setSaving] = React.useState<null | "save" | "rename">(null);
  const [confirm, confirmDialog] = useConfirm();

  React.useEffect(() => {
    if (!note) return;
    setNameEn(note.name_en);
    setVisual(note.visual);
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
  const dirty = nameEn.trim() !== note.name_en || visual.trim() !== note.visual;
  const target = rename.trim();
  const merges =
    target !== "" && target !== note.name && names.includes(target);

  async function save() {
    if (!note) return;
    setSaving("save");
    const res = await adminFetch(`/api/admin/notes/${note.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nameEn, visual }),
    });
    setSaving(null);
    if (!res.ok) {
      toast.error(res.error, "Хадгалж чадсангүй");
      return;
    }
    toast.success("Хадгалагдлаа. Зургийг шинэчлэх бол «Зураг дахин үүсгэх».");
    router.refresh();
  }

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
    setSaving("rename");
    const res = await adminFetch<{ products: number }>(
      "/api/admin/notes/rename",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: note.name, to: target }),
      },
    );
    setSaving(null);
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

  return (
    <ResponsiveDialog
      open={note !== null}
      onOpenChange={(o) => !o && onClose()}
      title={note.name}
      description={`${note.usage} бараанд орсон · ${STATUS_LABEL[note.image_status]}`}
    >
      <div className="space-y-5">
        {note.image_url && (
          <div className="bg-muted relative mx-auto size-28 overflow-hidden rounded-full">
            <Image
              src={note.image_url}
              alt=""
              fill
              sizes="112px"
              className="object-cover"
            />
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="note-en">Англи нэр</Label>
          <Input
            id="note-en"
            value={nameEn}
            placeholder="Жишээ нь: Bergamot"
            onChange={(e) => setNameEn(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="note-visual">Зурагт юу харуулах (англиар)</Label>
          <Input
            id="note-visual"
            value={visual}
            placeholder="Хоосон бол англи нэрийг зурна"
            onChange={(e) => setVisual(e.target.value)}
          />
          <p className="text-muted-foreground text-xs">
            Биетгүй нотод: мускус → «soft fluffy white cotton», амброксан →
            «smooth grey sea pebbles».
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <LoadingButton
            loading={saving === "save"}
            disabled={!dirty || saving !== null}
            onClick={() => void save()}
          >
            Хадгалах
          </LoadingButton>
          {imageGenEnabled && (
            <LoadingButton
              variant="secondary"
              loading={busy}
              disabled={busy || dirty || saving !== null}
              title={dirty ? "Эхлээд хадгална уу" : undefined}
              onClick={() => onGenerate(note.id)}
            >
              <Sparkles aria-hidden className="size-4" />
              {note.image_url ? "Зураг дахин үүсгэх" : "Зураг үүсгэх"}
            </LoadingButton>
          )}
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
            loading={saving === "rename"}
            disabled={!target || target === note.name || saving !== null}
            onClick={() => void doRename()}
          >
            {merges ? "Нэгтгэх" : "Нэр солих"}
          </LoadingButton>
        </div>
      </div>
      {confirmDialog}
    </ResponsiveDialog>
  );
}
