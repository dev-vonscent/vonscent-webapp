import "server-only";
import { cache } from "react";
import { after } from "next/server";
import { unstable_cache } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { CACHE_TAG_NOTES } from "@/lib/cache-tags";
import { env, isImageGenConfigured, isSupabaseConfigured } from "@/lib/env";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createAdminClient } from "@/lib/supabase/admin";
import { SEED_PRODUCTS } from "@/features/products/seed";
import { STORAGE_BUCKET } from "@/lib/storage/storage";
import {
  NOTE_COLUMNS,
  ensureNotes,
  generateNoteImages,
  type NoteRow,
} from "@/lib/notes/generate";

/**
 * Нотын толь (0208, туг `note_images`) — серверийн тал.
 *
 * `notes` нь RLS-ээр хаалттай (батлагдаагүй AI зургийн URL anon-д ил
 * гарахгүй) тул service role-оор уншина. Cookie уншдаггүй тул барааны хуудас
 * ISR хэвээр.
 */

/**
 * Батлагдсан зурагтай нот → зургийн URL. Барааны хуудас бүр уншдаг.
 *
 * `revalidate` өгөөгүй: зөвхөн админы үйлдэл (батлах, татгалзах, нэр солих)
 * өөрчилдөг бөгөөд тэр бүрд `revalidateNotes()` tag-ийг цэвэрлэдэг.
 */
export const getNoteImages = cache(
  unstable_cache(
    async (): Promise<Record<string, string>> => {
      if (!isSupabaseConfigured) return {};
      const db = createAdminClient();
      if (!db) return {};
      const { data, error } = await db
        .from("notes")
        .select("name, image_url")
        .eq("image_status", "approved")
        .not("image_url", "is", null);
      if (error) throw new Error(`notes: ${error.message}`);
      return Object.fromEntries(
        ((data as { name: string; image_url: string }[] | null) ?? []).map(
          (r) => [r.name, r.image_url],
        ),
      );
    },
    ["note-images-v1"],
    { tags: [CACHE_TAG_NOTES] },
  ),
);

export interface AdminNote extends NoteRow {
  /** Хэдэн бараанд орсон. */
  usage: number;
}

/** Админы «Нотууд» хуудас: бүх нот, хэрэглээний тоотой. */
export async function listAdminNotes(): Promise<AdminNote[]> {
  if (!isSupabaseConfigured) return demoNotes();
  const db = createAdminClient();
  if (!db) return [];
  const [{ data: notes, error }, { data: products, error: pe }] =
    await Promise.all([
      db.from("notes").select(NOTE_COLUMNS).order("name"),
      db.from("products").select("notes_top, notes_heart, notes_base"),
    ]);
  if (error) throw new Error(`notes: ${error.message}`);
  if (pe) throw new Error(`products: ${pe.message}`);
  const usage = new Map<string, number>();
  for (const p of (products ?? []) as {
    notes_top: string[];
    notes_heart: string[];
    notes_base: string[];
  }[]) {
    for (const n of new Set([...p.notes_top, ...p.notes_heart, ...p.notes_base]))
      usage.set(n, (usage.get(n) ?? 0) + 1);
  }
  return ((notes ?? []) as NoteRow[]).map((n) => ({
    ...n,
    usage: usage.get(n.name) ?? 0,
  }));
}

/** Сангүй демо (e2e): seed барааны нотууд, зураггүй. */
function demoNotes(): AdminNote[] {
  const usage = new Map<string, number>();
  for (const p of SEED_PRODUCTS)
    for (const n of new Set([...p.notesTop, ...p.notesHeart, ...p.notesBase]))
      usage.set(n, (usage.get(n) ?? 0) + 1);
  return [...usage]
    .sort(([a], [b]) => a.localeCompare(b, "mn"))
    .map(([name, count], i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      name,
      name_en: "",
      visual: "",
      image_url: null,
      image_status: "none" as const,
      usage: count,
    }));
}

/** Толь дээрх бүх нотын нэр («Нот шалгах»-ын санал). */
export async function listNoteNames(): Promise<string[]> {
  const db = createAdminClient();
  if (!db) return [];
  const { data, error } = await db.from("notes").select("name");
  if (error) return [];
  return ((data as { name: string }[] | null) ?? []).map((r) => r.name);
}

/** Зургийг сонгосон нотуудад (≤9 нэг тор) үүсгэнэ — админы товч. */
export async function generateForIds(ids: string[]) {
  const db = createAdminClient();
  if (!db) throw new Error("NO_DB");
  const { data, error } = await db
    .from("notes")
    .select(NOTE_COLUMNS)
    .in("id", ids);
  if (error) throw new Error(error.message);
  return generateNoteImages(
    db,
    { apiKey: env.openaiKey, bucket: STORAGE_BUCKET },
    (data ?? []) as NoteRow[],
  );
}

/**
 * Бараа хадгалсны дараа: шинэ нотыг толь дээр нэмж, зургийг нь ар талд
 * үүсгэнэ (`after()` — админ хүлээхгүй). Туг хаалттай үед юу ч бичихгүй:
 * prod дээр нээгдэхээс өмнө өгөгдөл хуримтлагдах ёсгүй. Зураг `pending`
 * төлөвтэй үүснэ — админ батлах хүртэл дэлгүүрт гарахгүй.
 */
export function syncNotesAfterSave(names: string[]): void {
  if (!isSupabaseConfigured || names.length === 0) return;
  after(async () => {
    try {
      if (!(await isFeatureEnabled("note_images"))) return;
      const db = createAdminClient();
      if (!db) return;
      const added = await ensureNotes(db, names);
      if (added.length === 0 || !isImageGenConfigured) return;
      await generateNoteImages(
        db,
        { apiKey: env.openaiKey, bucket: STORAGE_BUCKET },
        added,
      );
    } catch (e) {
      Sentry.captureException(e);
    }
  });
}
