import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/storage/limits";
import { imageUploadFailure } from "@/lib/storage/report";
import { STORAGE_BUCKET } from "@/lib/storage/storage";
import { revalidateNotes } from "@/lib/cache";
import { toNoteChip } from "@/lib/ai/note-chip";
import { NOTE_COLUMNS, ensureNotes, type NoteRow } from "@/lib/notes/generate";
import { noteNameSchema } from "@/lib/validators/note";
import { notesGuard } from "@/features/notes/guard";

export const dynamic = "force-dynamic";

/**
 * Нотын зураг оруулах / солих (0208, туг `note_images`).
 *
 * Шинэ нотын зургийг админ өөрөө үүсгэж (prompt: `lib/notes/prompt.ts`)
 * шалгаад оруулдаг тул батлах алхамгүй — шууд `approved`. Толь дээр
 * байхгүй нот бол мөрийг нь үүсгэнэ (бараа хадгалахаас ӨМНӨ «Нот шалгах»-аас
 * дуудагдана). Зургийг голоос нь дөрвөлжин тайрч 320px webp болгоно.
 *
 * Хуучин зургийг устгахгүй: ISR хуудас дахин үүсэх хүртэл иш татсаар байж
 * болно (`lib/notes/generate.ts`-тэй ижил).
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const name = noteNameSchema.safeParse(form?.get("name"));
    if (!(file instanceof File) || !name.success) {
      return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "PNG, JPEG эсвэл WebP зураг оруулна уу." },
        { status: 400 },
      );
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Зураг хэт том (4MB хүртэл)." },
        { status: 400 },
      );
    }
    const g = await notesGuard();
    if (g.res) return g.res;

    const chip = await toNoteChip(await file.arrayBuffer());
    if (!chip) {
      return NextResponse.json(
        { error: "Зургийг уншиж чадсангүй." },
        { status: 400 },
      );
    }

    await ensureNotes(g.db, [name.data]);
    const { data: row, error } = await g.db
      .from("notes")
      .select(NOTE_COLUMNS)
      .eq("name", name.data)
      .maybeSingle();
    if (error || !row) {
      return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
    }
    const note = row as NoteRow;

    const path = `notes/${note.id}-${randomUUID()}.webp`;
    const { error: ue } = await g.db.storage
      .from(STORAGE_BUCKET)
      .upload(path, chip, {
        contentType: "image/webp",
        cacheControl: "31536000",
      });
    if (ue) {
      return NextResponse.json({ error: "UPLOAD_FAILED" }, { status: 500 });
    }
    const url = g.db.storage.from(STORAGE_BUCKET).getPublicUrl(path)
      .data.publicUrl;
    const { error: se } = await g.db
      .from("notes")
      .update({
        image_url: url,
        image_status: "approved",
        updated_at: new Date().toISOString(),
      })
      .eq("id", note.id);
    if (se) {
      await g.db.storage.from(STORAGE_BUCKET).remove([path]);
      return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
    }
    revalidateNotes();
    return NextResponse.json({ ok: true, url });
  } catch (err) {
    return imageUploadFailure(err);
  }
}
