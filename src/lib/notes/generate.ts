import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateNoteChips, noteSubject } from "@/lib/ai/note-chip";
import { NOTE_GRID_CELLS } from "@/lib/constants";
import { describeNotes } from "@/lib/ai/notes-en";
import { loadNoteOverrides } from "@/lib/ai/note-overrides";

/**
 * Нотын толь (0208)-ийн бичих тал: мөр нэмэх, зураг үүсгэх. Админы route
 * (`features/notes/server.ts`) болон batch script (`scripts/note-chips.ts`)
 * хоёулаа дууддаг тул `server-only` / env импортлохгүй — client, түлхүүр,
 * bucket-ийг дуудагч өгнө.
 */

export interface NoteRow {
  id: string;
  name: string;
  name_en: string;
  visual: string;
  image_url: string | null;
  image_status: "none" | "pending" | "approved" | "rejected";
}

export const NOTE_COLUMNS = "id, name, name_en, visual, image_url, image_status";

/**
 * Толь дээр байхгүй нотуудын мөрийг нэмнэ (англи нэр нь кодын хүснэгт +
 * `note_translations`-аас). Шинээр нэмэгдсэн мөрүүдийг буцаана.
 */
export async function ensureNotes(
  db: SupabaseClient,
  names: string[],
): Promise<NoteRow[]> {
  const wanted = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (wanted.length === 0) return [];
  // Толь жижиг (хэдэн зуун мөр) — `.in()` нь кирилл нэрсийг URL-д
  // кодлоод хэдэн зуун нот дээр хүсэлтийн хязгаараас хэтэрдэг.
  const { data: existing, error } = await db.from("notes").select("name");
  if (error) throw new Error(`notes: ${error.message}`);
  const have = new Set((existing ?? []).map((r: { name: string }) => r.name));
  const missing = wanted.filter((n) => !have.has(n));
  if (missing.length === 0) return [];
  const overrides = await loadNoteOverrides(db);
  const rows = describeNotes(missing, overrides).map((n) => ({
    name: n.mn,
    name_en: n.en,
  }));
  const { data, error: ie } = await db
    .from("notes")
    .upsert(rows, { onConflict: "name", ignoreDuplicates: true })
    .select(NOTE_COLUMNS);
  if (ie) throw new Error(`notes insert: ${ie.message}`);
  return (data ?? []) as NoteRow[];
}

/** Public URL-аас bucket доторх зам. */
export function pathOf(url: string, bucket: string): string | null {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : url.slice(i + marker.length);
}

export interface GenerateResult {
  done: string[];
  failed: { name: string; error: string }[];
}

/**
 * Нотуудын зургийг 9-өөр бөөгнөрүүлж үүсгээд storage-д хадгалж, мөрийг
 * `pending` болгоно (дэлгүүрт админ баталсны дараа л гарна). Англи нэргүй
 * нотыг алгасна. Хуучин зураг байвал storage-аас устгана.
 */
export async function generateNoteImages(
  db: SupabaseClient,
  opts: { apiKey: string; bucket: string; onBatch?: (names: string[]) => void },
  notes: NoteRow[],
): Promise<GenerateResult> {
  const result: GenerateResult = { done: [], failed: [] };
  const drawable = notes.filter((n) => noteSubject(n));
  for (const n of notes) {
    if (!noteSubject(n)) result.failed.push({ name: n.name, error: "Англи нэргүй" });
  }
  for (let i = 0; i < drawable.length; i += NOTE_GRID_CELLS) {
    const batch = drawable.slice(i, i + NOTE_GRID_CELLS);
    opts.onBatch?.(batch.map((n) => n.name));
    let images: Buffer[];
    try {
      images = await generateNoteChips(opts.apiKey, batch.map(noteSubject));
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      for (const n of batch) result.failed.push({ name: n.name, error });
      continue;
    }
    for (let k = 0; k < batch.length; k++) {
      const note = batch[k];
      const path = `notes/${note.id}-${randomUUID()}.webp`;
      const { error: ue } = await db.storage
        .from(opts.bucket)
        .upload(path, images[k], {
          contentType: "image/webp",
          upsert: true,
          cacheControl: "31536000",
        });
      if (ue) {
        result.failed.push({ name: note.name, error: ue.message });
        continue;
      }
      const url = db.storage.from(opts.bucket).getPublicUrl(path).data.publicUrl;
      const { error: we } = await db
        .from("notes")
        .update({
          image_url: url,
          image_status: "pending",
          updated_at: new Date().toISOString(),
        })
        .eq("id", note.id);
      if (we) {
        result.failed.push({ name: note.name, error: we.message });
        continue;
      }
      // Батлагдсан хуучин зургийг устгахгүй: ISR хуудаснууд (stale-while-
      // revalidate) түүнийг дахин үүсгэлт хүртэл иш татсаар байдаг.
      const old =
        note.image_status !== "approved" &&
        note.image_url &&
        pathOf(note.image_url, opts.bucket);
      if (old) await db.storage.from(opts.bucket).remove([old]);
      result.done.push(note.name);
    }
  }
  return result;
}
