import { NextResponse } from "next/server";
import { revalidateNotes } from "@/lib/cache";
import { noteReviewSchema } from "@/lib/validators/note";
import { notesGuard } from "@/features/notes/guard";

/**
 * AI зургийг батлах / татгалзах (олноор). Батлагдсан зураг л барааны
 * хуудсанд гарна. Зураггүй нотыг батлахгүй.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = noteReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const g = await notesGuard();
  if (g.res) return g.res;

  const { data, error } = await g.db
    .from("notes")
    .update({
      image_status: parsed.data.status,
      updated_at: new Date().toISOString(),
    })
    .in("id", parsed.data.ids)
    .not("image_url", "is", null)
    .select("id");
  if (error) return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  revalidateNotes();
  return NextResponse.json({ ok: true, count: data?.length ?? 0 });
}
