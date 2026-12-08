import type { NoteRow } from "./generate";

/**
 * Нэг сангийн (dev) батлагдсан нотын зургийг нөгөө сан (prod) руу хуулах
 * төлөвлөгөө — `scripts/note-chips.ts --copy-from-dev`. AI дахин дуудахгүй:
 * dev дээр нүдээр шалгаж баталсан зургийг яг хэвээр нь ашиглана.
 *
 * Нэрээр (яг таарах) тулгана — тиймээс эхлээд `normalize-notes`-оор хоёр
 * сангийн нэрийг ижил болгосон байх ёстой. Зорилтот санд аль хэдийн
 * батлагдсан зургийг дарахгүй.
 */
export interface NoteCopyPlan {
  /** Хуулах: зорилтот мөр ← эх мөр. */
  copy: { target: NoteRow; source: NoteRow }[];
  /** Аль хэдийн батлагдсан зурагтай — хөндөхгүй. */
  kept: NoteRow[];
  /** Бараанд орсон ч эх санд батлагдсан зураггүй — админ оруулна. */
  missing: NoteRow[];
}

export function planNoteCopy(
  source: NoteRow[],
  target: NoteRow[],
  used: Set<string>,
): NoteCopyPlan {
  const approved = new Map(
    source
      .filter((n) => n.image_status === "approved" && n.image_url)
      .map((n) => [n.name, n]),
  );
  const plan: NoteCopyPlan = { copy: [], kept: [], missing: [] };
  for (const t of target) {
    if (t.image_status === "approved" && t.image_url) {
      plan.kept.push(t);
      continue;
    }
    const s = approved.get(t.name);
    if (s) plan.copy.push({ target: t, source: s });
    else if (used.has(t.name)) plan.missing.push(t);
  }
  return plan;
}
