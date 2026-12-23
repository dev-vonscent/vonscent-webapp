import { Card, CardContent } from "@/components/ui/card";
import { SkeletonBlock } from "@/components/shared/skeletons";

/**
 * Хэрэглэгчийн хуудасны хэлбэр: avatar толгой → тоо → хүснэгт, баруун талд
 * холбоо барих + удирдах. Ерөнхий `DetailSkeleton` (зурагтай мөрүүд) энэ
 * хуудастай таардаггүй тул ачаалах үед layout үсэрдэг байв.
 */
export default function Loading() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Хэрэглэгч ачаалж байна"
    >
      <SkeletonBlock className="h-4 w-28" />
      <div className="flex items-center gap-4">
        <SkeletonBlock className="size-18 shrink-0 rounded-full" />
        <div className="space-y-2">
          <SkeletonBlock className="h-7 w-44" />
          <div className="flex gap-2">
            <SkeletonBlock className="h-5 w-16 rounded-full" />
            <SkeletonBlock className="h-5 w-20 rounded-full" />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="max-lg:contents lg:space-y-6">
          <Card className="max-lg:order-1">
            <CardContent className="grid grid-cols-3 gap-4 p-5">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <SkeletonBlock className="h-6 w-20" />
                  <SkeletonBlock className="h-3 w-16" />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card className="max-lg:order-4">
            <CardContent className="space-y-3 p-5">
              <SkeletonBlock className="h-4 w-32" />
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                  <SkeletonBlock className="h-4 w-16" />
                  <SkeletonBlock className="h-4 flex-1" />
                  <SkeletonBlock className="h-4 w-20" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
        <div className="max-lg:contents lg:space-y-6">
          {[5, 4].map((rows, i) => (
            <Card
              key={i}
              className={i === 0 ? "max-lg:order-2" : "max-lg:order-3"}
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
