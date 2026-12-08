"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { Checkbox } from "@/components/ui/checkbox";
import { adminFetch } from "@/features/admin/lib/mutate";
import { toast } from "@/lib/toast";
import type { NoteLookup } from "@/lib/ai/notes-en";
import { noteSubject } from "@/lib/notes/prompt";
import {
  CopyNotePromptButton,
  NoteImageUploadButton,
} from "@/features/notes/components/note-image-actions";

type Row = { en: string; isAbstract: boolean };

const keyOf = (notes: string[]) => notes.join("|");

/**
 * «Бергамот, Ягаан перец» дахь нэг нотыг сольж, давхардлыг хасна — «Нот
 * шалгах»-ын санал болгосон нэрийг формын текстэд буулгахад.
 */
export function replaceNoteInText(
  text: string,
  from: string,
  to: string,
): string {
  const out: string[] = [];
  for (const raw of text.split(",")) {
    const n = raw.trim();
    if (!n) continue;
    const v = n === from ? to : n;
    if (!out.includes(v)) out.push(v);
  }
  return out.join(", ");
}

/**
 * «Нот шалгах» — бараа үүсгэх формд, хадгалахаас ӨМНӨ.
 *
 * AI лавлах зурагтай бараа хадгалмагц нотын зураг үүсдэг бөгөөд англи нэргүй
 * нот түүнд орохгүй. Энд нот бүр зурагт ямар англи нэрээр орохыг харуулж,
 * дутууг нь бөглүүлж, буруугийнх нь засуулна. Хадгалсан нэр `note_translations`
 * (0102)-д орох тул засах хуудасны «Англи нэргүй нот» самбартай нэг эх сурвалж.
 *
 * `openSignal` нэмэгдэх бүрд (сервер NOTES_UNTRANSLATED буцаасан) өөрөө
 * шалгаж, харагдах газар гүйлгэнэ.
 *
 * Нотын толь (0208, туг `note_images`) нээлттэй үед толь дээр байхгүй нотыг
 * «Шинэ нот» гэж тэмдэглэж, ойролцоо нэр байвал нэг товчоор солуулна
 * (`onReplace`) — ижил нот өөр нэрээр давхар бүртгэгдэхгүйн тулд. Зураггүй
 * нотод админ prompt хуулж, өөрөө үүсгэсэн зургаа оруулна — эс бөгөөс сервер
 * барааг хадгалахгүй (NOTES_WITHOUT_IMAGE).
 */
export function NoteCheckPanel({
  notes,
  openSignal = 0,
  onReplace,
}: {
  notes: string[];
  openSignal?: number;
  onReplace?: (from: string, to: string) => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [lookup, setLookup] = React.useState<NoteLookup[] | null>(null);
  const [dictionary, setDictionary] = React.useState<
    Record<string, string | null>
  >({});
  const [withoutImage, setWithoutImage] = React.useState<string[]>([]);
  const [rows, setRows] = React.useState<Record<string, Row>>({});
  const [checkedKey, setCheckedKey] = React.useState("");
  const [checking, setChecking] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [msg, setMsg] = React.useState<string | null>(null);

  const check = React.useCallback(async () => {
    if (notes.length === 0) {
      setLookup(null);
      setMsg("Нот оруулаагүй байна.");
      return;
    }
    setChecking(true);
    setMsg(null);
    const res = await adminFetch<{
      notes: NoteLookup[];
      dictionary?: Record<string, string | null>;
      withoutImage?: string[];
    }>("/api/admin/note-translations/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });
    setChecking(false);
    if (!res.ok || !res.data) {
      setMsg(`Шалгаж чадсангүй: ${res.ok ? "хариу ирсэнгүй" : res.error}`);
      return;
    }
    const found = res.data.notes;
    setLookup(found);
    setDictionary(res.data.dictionary ?? {});
    setWithoutImage(res.data.withoutImage ?? []);
    setRows(
      Object.fromEntries(
        found.map((n) => [n.mn, { en: n.en, isAbstract: n.isAbstract }]),
      ),
    );
    setCheckedKey(keyOf(notes));
  }, [notes]);

  // Сервер хадгалахаас татгалзсан — самбарыг нээж, дутууг харуулна.
  React.useEffect(() => {
    if (openSignal === 0) return;
    void check();
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    // Зөвхөн дохио өөрчлөгдөхөд — нот бичих бүрд дахин шалгахгүй.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  const rowOf = (n: NoteLookup) =>
    rows[n.mn] ?? { en: n.en, isAbstract: n.isAbstract };
  const valid = (r: Row) => r.isAbstract || r.en.trim().length > 0;
  // Өөрчилсөн (эсвэл шинээр бөглөсөн) мөрүүд л хадгалагдана — кодын хүснэгтэд
  // зөв байгаа нотыг `note_translations`-д хуулахгүй.
  const dirty = (lookup ?? []).filter((n) => {
    const r = rowOf(n);
    return valid(r) && (r.en.trim() !== n.en || r.isAbstract !== n.isAbstract);
  });
  const missing = (lookup ?? []).filter((n) => n.source === null);
  const newNotes = (lookup ?? []).filter((n) => n.mn in dictionary);
  const stale = lookup !== null && checkedKey !== keyOf(notes);

  function patch(mn: string, next: Partial<Row>) {
    setRows((r) => ({
      ...r,
      [mn]: { ...(r[mn] ?? { en: "", isAbstract: false }), ...next },
    }));
  }

  async function save() {
    if (dirty.length === 0 || saving) return;
    setSaving(true);
    setMsg(null);
    const res = await adminFetch("/api/admin/note-translations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: dirty.map((n) => ({
          mn: n.mn,
          en: rowOf(n).en,
          isAbstract: rowOf(n).isAbstract,
        })),
      }),
    });
    setSaving(false);
    if (!res.ok) {
      setMsg(
        res.error.includes("NOT_MIGRATED")
          ? "Сан шинэчлэгдээгүй байна (0102 migration)."
          : `Хадгалж чадсангүй: ${res.error}`,
      );
      return;
    }
    toast.success(`${dirty.length} нотын англи нэр хадгалагдлаа.`);
    await check();
  }

  return (
    <div ref={ref} className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <LoadingButton
          loading={checking}
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void check()}
        >
          Нот шалгах
        </LoadingButton>
        <p className="text-muted-foreground text-xs">
          Нот бүр үнэрийн зурагт ямар англи нэрээр орохыг хадгалахаас өмнө
          шалгана.
        </p>
      </div>

      {lookup && (
        <div
          className={
            missing.length
              ? "bg-warning/10 space-y-3 rounded-md p-4"
              : "bg-muted/40 space-y-3 rounded-md p-4"
          }
        >
          <p className="text-sm font-medium">
            {missing.length
              ? `${missing.length} нот англи нэргүй — бөглөхгүй бол зурагт орохгүй, AI зурагтай бараа хадгалагдахгүй.`
              : "Бүх нот англи нэртэй. Буруу байвал засаад хадгална уу."}
          </p>
          {newNotes.length > 0 && (
            <p className="text-muted-foreground text-xs">
              {newNotes.length} нот толь дээр шинэ. Өөр нэрээр бүртгэгдсэн нот
              бол санал болгосон нэрийг сонгоно уу.
            </p>
          )}
          {withoutImage.length > 0 && (
            <div className="bg-background space-y-3 rounded-md p-3">
              <p className="text-sm font-medium">
                {withoutImage.length} нот зураггүй — зургийг нь оруулахгүй бол
                бараа хадгалагдахгүй.
              </p>
              <p className="text-muted-foreground text-xs">
                «Prompt хуулах» → ChatGPT-д буулгаж зураг үүсгэнэ → шалгаад
                «Зураг оруулах». Дугуйгаар тайрагдах тул гол зүйл нь төвдөө
                байвал зохино.
              </p>
              <ul className="space-y-3">
                {withoutImage.map((mn) => {
                  const r = rows[mn];
                  const subject = r
                    ? noteSubject({
                        name_en: r.isAbstract ? "" : r.en.trim(),
                        visual: "",
                      })
                    : "";
                  return (
                    <li
                      key={mn}
                      className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-center"
                    >
                      <span className="min-w-0 text-sm font-medium">
                        {mn}
                        {!subject && (
                          <span className="text-muted-foreground block text-xs font-normal">
                            Prompt-д англи нэр хэрэгтэй — доор бөглөнө үү.
                          </span>
                        )}
                      </span>
                      {/* Mobile-д хоёр товч тэгш хоёр баганад, нэрийн доор. */}
                      <div className="grid grid-cols-2 gap-2 sm:contents">
                        <CopyNotePromptButton subject={subject} />
                        <NoteImageUploadButton
                          name={mn}
                          hasImage={false}
                          onDone={() =>
                            setWithoutImage((w) => w.filter((x) => x !== mn))
                          }
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {stale && (
            <p className="text-warning text-xs">
              Нот өөрчлөгдсөн байна — «Нот шалгах»-ыг дахин дарна уу.
            </p>
          )}
          <ul className="space-y-2">
            {lookup.map((n) => {
              const r = rowOf(n);
              return (
                <li
                  key={n.mn}
                  className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(10rem,auto)_1fr_auto]"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      className={
                        n.source === null
                          ? "text-destructive text-sm font-medium"
                          : "text-sm font-medium"
                      }
                    >
                      {n.mn}
                    </span>
                    {n.mn in dictionary && (
                      <span className="text-muted-foreground text-xs">
                        Шинэ нот
                      </span>
                    )}
                    {dictionary[n.mn] && onReplace && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          onReplace(n.mn, dictionary[n.mn]!);
                          setLookup(null);
                          toast.success(
                            `«${n.mn}» → «${dictionary[n.mn]}». Дахин шалгана уу.`,
                          );
                        }}
                      >
                        «{dictionary[n.mn]}» болгох
                      </Button>
                    )}
                  </div>
                  <Input
                    aria-label={`${n.mn} — англи нэр`}
                    aria-invalid={n.source === null && !valid(r)}
                    placeholder="Жишээ нь: Peony"
                    value={r.en}
                    disabled={r.isAbstract}
                    onChange={(e) => patch(n.mn, { en: e.target.value })}
                    // Барааны формын дотор байгаа тул Enter нь барааг
                    // хадгалахгүй, орчуулгыг хадгална.
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void save();
                      }
                    }}
                  />
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={r.isAbstract}
                      onCheckedChange={(v) =>
                        patch(n.mn, { isAbstract: Boolean(v) })
                      }
                    />
                    Дүрслэх боломжгүй
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <LoadingButton
              loading={saving}
              type="button"
              size="sm"
              onClick={save}
              disabled={dirty.length === 0}
            >
              Англи нэрийг хадгалах
            </LoadingButton>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setLookup(null)}
            >
              Хаах
            </Button>
          </div>
        </div>
      )}
      {msg && <p className="text-destructive text-xs">{msg}</p>}
    </div>
  );
}
