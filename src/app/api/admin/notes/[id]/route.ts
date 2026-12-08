import { NextResponse } from "next/server";
import { z } from "zod";
import { noteUpdateSchema } from "@/lib/validators/note";
import { notesGuard } from "@/features/notes/guard";

/** Нотын англи нэр / дүрслэл засах (зураг үүсгэхэд ашиглагдана). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success)
    return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  const body = await req.json().catch(() => null);
  const parsed = noteUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const g = await notesGuard();
  if (g.res) return g.res;

  const patch: Record<string, string> = { updated_at: new Date().toISOString() };
  if (parsed.data.nameEn !== undefined) patch.name_en = parsed.data.nameEn;
  if (parsed.data.visual !== undefined) patch.visual = parsed.data.visual;
  const { data, error } = await g.db
    .from("notes")
    .update(patch)
    .eq("id", id)
    .select("id");
  if (error) return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  if (!data?.length)
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  // Дэлгүүрт зөвхөн нэр, зураг харагдана — англи нэр/дүрслэл кэшэд нөлөөгүй.
  return NextResponse.json({ ok: true });
}
