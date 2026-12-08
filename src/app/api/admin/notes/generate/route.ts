import { NextResponse } from "next/server";
import { isImageGenConfigured } from "@/lib/env";
import { revalidateNotes } from "@/lib/cache";
import { noteGenerateSchema } from "@/lib/validators/note";
import { generateForIds } from "@/features/notes/server";
import { notesGuard } from "@/features/notes/guard";

/** Нэг тор (≤9 нот) үүсгэлт 30–60 секунд. */
export const maxDuration = 120;

/**
 * Сонгосон нотуудын зургийг (дахин) үүсгэнэ — нэг AI дуудлага. Шинэ зураг
 * `pending` төлөвтэй (өмнө нь батлагдсан байсан ч) — админ дахин батална.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = noteGenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const g = await notesGuard();
  if (g.res) return g.res;
  if (!isImageGenConfigured)
    return NextResponse.json({ error: "NO_IMAGE_GEN" }, { status: 503 });

  try {
    const result = await generateForIds(parsed.data.ids);
    // Өмнө батлагдсан зураг `pending` болсон бол дэлгүүрээс буух ёстой.
    revalidateNotes();
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "GENERATE_FAILED" },
      { status: 500 },
    );
  }
}
