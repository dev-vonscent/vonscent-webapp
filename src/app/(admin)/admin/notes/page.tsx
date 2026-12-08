import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { listAdminNotes } from "@/features/notes/server";
import { NoteManager } from "@/features/admin/components/note-manager";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = { title: "Нотууд" };

/** Админ → Каталог → Нотууд (0208, туг `note_images`). */
export default async function NotesPage() {
  if (!(await isFeatureEnabled("note_images"))) notFound();
  const notes = await listAdminNotes();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Нотууд"
        count={notes.length}
        description="Барааны хуудасны нотын зураг. Нот дээр дарж зургийг солих, нэрийг өөрчлөх; аль ч бараанд ороогүй нотыг устгаж болно. Шинэ нот бараа хадгалах үед «Нот шалгах»-аас нэмэгдэнэ."
      />
      <NoteManager notes={notes} />
    </div>
  );
}
