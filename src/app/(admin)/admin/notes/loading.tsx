import { SkeletonBlock } from "@/components/shared/skeletons";

/**
 * «Нотууд»-ын хэлбэр: PageHeader (гарчиг + тоо + 2 мөр тайлбар), хайлт,
 * NoteManager-ийн тор (3 / 4 / 5 / 7 багана, дөрвөлжин зураг + 2 мөр).
 * Ижил хайрцгуудыг эзэлдэг тул бодит контент үсрэлтгүй орж ирнэ.
 */
export default function Loading() {
  return (
    <div role="status" aria-label="Ачаалж байна" className="space-y-6">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="h-8 w-32" />
          <SkeletonBlock className="h-6 w-10 rounded-full" />
        </div>
        <SkeletonBlock className="h-4 w-full max-w-prose" />
        <SkeletonBlock className="h-4 w-full max-w-prose sm:w-3/4 sm:max-w-md" />
        {/* Mobile-д тайлбар 3 мөр болдог. */}
        <SkeletonBlock className="h-4 w-1/2 sm:hidden" />
      </div>
      <div className="space-y-4">
        <SkeletonBlock className="h-10 w-full rounded-md sm:max-w-72" />
        <ul className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-7">
          {Array.from({ length: 21 }).map((_, i) => (
            <li key={i} className="min-w-0">
              <SkeletonBlock className="aspect-square w-full rounded-lg" />
              <SkeletonBlock className="mt-1.5 h-4 w-3/4" />
              <SkeletonBlock className="mt-1 h-3 w-1/2" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
