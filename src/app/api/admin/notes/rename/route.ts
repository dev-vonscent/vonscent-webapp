import { NextResponse } from "next/server";
import { revalidateNotes, revalidatePublic } from "@/lib/cache";
import { noteRenameSchema } from "@/lib/validators/note";
import { notesGuard } from "@/features/notes/guard";
import { pathOf } from "@/lib/notes/generate";
import { STORAGE_BUCKET } from "@/lib/storage/storage";

/**
 * Нотын нэр солих эсвэл өөр нот руу нэгтгэх (`rename_note`, 0208): бүх
 * барааны нотын массив нэг transaction-д шинэчлэгдэнэ. Шинэ нэр толь дээр
 * байвал хуучин мөр устана (нэгтгэл).
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = noteRenameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const g = await notesGuard();
  if (g.res) return g.res;

  const { from, to } = parsed.data;
  // Нэгтгэлийн өмнөх төлөв: устах мөрийн зураг, англи орчуулга.
  const [{ data: rows }, { data: tr }] = await Promise.all([
    g.db
      .from("notes")
      .select("name, image_url, image_status")
      .in("name", [from, to]),
    g.db
      .from("note_translations")
      .select("mn, en, is_abstract")
      .in("mn", [from, to]),
  ]);
  const fromRow = rows?.find((r) => r.name === from);
  const merged = rows?.some((r) => r.name === to) ?? false;

  const { data, error } = await g.db.rpc("rename_note", {
    p_from: from,
    p_to: to,
  });
  if (error) {
    if (error.message.includes("FEATURE_DISABLED"))
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    if (error.message.includes("INVALID_NAME"))
      return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
    return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  }
  const slugs = (data as string[] | null) ?? [];

  // Англи нэр шинэ нэр дээр алга бол хуучнаас нь хуулна — эс бөгөөс
  // AI тайлбар/зураг шинэ нэрийг дахин орчуулна.
  const fromTr = tr?.find((r) => r.mn === from);
  if (fromTr && !tr?.some((r) => r.mn === to)) {
    await g.db
      .from("note_translations")
      .upsert(
        { ...fromTr, mn: to },
        { onConflict: "mn", ignoreDuplicates: true },
      );
  }
  // Нэгтгэлээр устсан мөрийн зураг. Батлагдсаныг үлдээнэ: ISR хуудас
  // дахин үүсэх хүртэл иш татсаар байж болно (generate.ts-тэй ижил).
  const old =
    merged &&
    fromRow?.image_url &&
    fromRow.image_status !== "approved" &&
    pathOf(fromRow.image_url, STORAGE_BUCKET);
  if (old) await g.db.storage.from(STORAGE_BUCKET).remove([old]);

  revalidateNotes();
  // Барааны нот өөрчлөгдсөн — хайлт, карт, барааны хуудас (админы бичилт).
  if (slugs.length) revalidatePublic();
  return NextResponse.json({ ok: true, products: slugs.length });
}
