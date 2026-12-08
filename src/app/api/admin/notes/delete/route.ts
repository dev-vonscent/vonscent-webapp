import { NextResponse } from "next/server";
import { revalidateNotes } from "@/lib/cache";
import { noteDeleteSchema } from "@/lib/validators/note";
import { notesGuard } from "@/features/notes/guard";
import { pathOf } from "@/lib/notes/generate";
import { STORAGE_BUCKET } from "@/lib/storage/storage";

/**
 * Аль ч бараанд ороогүй нотыг толь дээрээс (зурагтай нь) устгана. Бараанд
 * орсон нотыг устгахгүй (409 NOTE_IN_USE) — тэр бараанууд нотгүй үлдэх тул
 * админ өөр нот руу нэгтгэнэ (rename). Хэрэглээг client-ийн тоонд биш, энд
 * сангаас дахин тоолно.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = noteDeleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const g = await notesGuard();
  if (g.res) return g.res;

  const { name } = parsed.data;
  const { data: products, error: pe } = await g.db
    .from("products")
    .select("notes_top, notes_heart, notes_base");
  if (pe) return NextResponse.json({ error: "LOAD_FAILED" }, { status: 500 });
  const usage = (
    (products ?? []) as {
      notes_top: string[];
      notes_heart: string[];
      notes_base: string[];
    }[]
  ).filter((p) =>
    [...p.notes_top, ...p.notes_heart, ...p.notes_base].some(
      (n) => n.trim() === name,
    ),
  ).length;
  if (usage > 0)
    return NextResponse.json(
      { error: "NOTE_IN_USE", products: usage },
      { status: 409 },
    );

  const { data: rows, error } = await g.db
    .from("notes")
    .delete()
    .eq("name", name)
    .select("image_url");
  if (error)
    return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  if (!rows?.length)
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  // Бараанд ороогүй тул ямар ч хуудас энэ зургийг иш татахгүй.
  const paths = rows
    .map((r) => r.image_url && pathOf(r.image_url, STORAGE_BUCKET))
    .filter((p): p is string => Boolean(p));
  if (paths.length) await g.db.storage.from(STORAGE_BUCKET).remove(paths);

  revalidateNotes();
  return NextResponse.json({ ok: true });
}
