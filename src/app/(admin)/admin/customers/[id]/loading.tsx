import { Card, CardContent } from "@/components/ui/card";
import { SkeletonBlock } from "@/components/shared/skeletons";

/**
 * Хэрэглэгчийн хуудасны хэлбэр: хавтас (нэр + түвшний шат → гол тоо + 12
 * сарын хэмнэл) → таб, баруун талд холбоо барих + удирдах. Ачаалах үед layout
 * үсрэхгүйн тулд бодит хуудастай ижил хэмжээтэй.
 */
export default function Loading() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Хэрэглэгч ачаалж байна"
    >
      <SkeletonBlock className="h-4 w-28" />
      <div className="bg-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-5">
            <SkeletonBlock className="size-22 shrink-0 rounded-full" />
            <div className="space-y-3">
              <SkeletonBlock className="h-9 w-52" />
              <div className="flex gap-2">
                <SkeletonBlock className="h-5 w-16 rounded-full" />
                <SkeletonBlock className="h-5 w-20 rounded-full" />
              </div>
            </div>
          </div>
          <div className="w-full space-y-3 lg:max-w-sm">
            <SkeletonBlock className="h-4 w-full" />
            <SkeletonBlock className="h-1.5 w-full rounded-full" />
          </div>
        </div>
        <div className="hairline-t grid gap-8 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-12">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className={i === 0 ? "col-span-2 space-y-2" : "space-y-2"}
              >
                <SkeletonBlock className={i === 0 ? "h-9 w-36" : "h-8 w-20"} />
                <SkeletonBlock className="h-3 w-20" />
              </div>
            ))}
          </div>
          <SkeletonBlock className="h-24 w-full" />
        </div>
      </div>
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="bg-card overflow-hidden rounded-2xl max-lg:order-2">
          <div className="hairline-b flex gap-6 px-5 py-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <SkeletonBlock key={i} className="h-4 w-16" />
            ))}
          </div>
          <div className="space-y-4 p-5 sm:p-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <SkeletonBlock className="h-4 w-16" />
                <SkeletonBlock className="h-4 flex-1" />
                <SkeletonBlock className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
        <div className="max-lg:contents lg:space-y-6">
          {[5, 4].map((rows, i) => (
            <Card
              key={i}
              className={i === 0 ? "max-lg:order-1" : "max-lg:order-3"}
            >
              <CardContent className="space-y-3 p-5">
                <SkeletonBlock className="h-4 w-28" />
                {Array.from({ length: rows }).map((_, j) => (
                  <SkeletonBlock key={j} className="h-4 w-full" />
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
