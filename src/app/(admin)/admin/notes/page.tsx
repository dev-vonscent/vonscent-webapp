import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isImageGenConfigured } from "@/lib/env";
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
        description="Барааны хуудасны нотын зураг. AI-аар үүссэн зураг батлагдсаны дараа л дэлгүүрт гарна; батлаагүй нот нэрийн эхний үсэгтэй дугуйгаар харагдана."
      />
      <NoteManager notes={notes} imageGenEnabled={isImageGenConfigured} />
    </div>
  );
}
