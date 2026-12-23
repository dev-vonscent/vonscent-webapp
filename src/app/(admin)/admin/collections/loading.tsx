import { HeadingSkeleton, SkeletonBlock } from "@/components/shared/skeletons";

/** Багц — гарчиг + «Шинэ багц» нэг мөрөнд, доор нь багцын мөрүүд. */
export default function Loading() {
  return (
    <div className="space-y-6" role="status" aria-label="Багц ачаалж байна">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <HeadingSkeleton />
        <SkeletonBlock className="h-10 w-36 rounded-md" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="bg-card flex items-center gap-3 rounded-xl p-3"
          >
            <SkeletonBlock className="size-12 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-48" />
              <SkeletonBlock className="h-3 w-32" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
