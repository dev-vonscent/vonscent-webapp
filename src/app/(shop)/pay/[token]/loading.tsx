import { SkeletonBlock } from "@/components/shared/skeletons";

/**
 * The payment page's own boundary, in the shape of the page it precedes:
 * cardless single column on a phone, summary rail beside a payment card from
 * md+, so the hand-over shifts nothing.
 *
 * Worth having rather than inheriting the group spinner — an order with no
 * invoice yet has to round-trip to merchant.qpay.mn before anything can
 * render, so this is on screen long enough to matter.
 */
export default function Loading() {
  return (
    <div
      className="mx-auto max-w-lg px-4 pt-4 pb-10 md:grid md:max-w-4xl md:grid-cols-[minmax(0,1fr)_420px] md:items-start md:gap-14 md:py-16"
      role="status"
      aria-label="Төлбөрийн хуудас ачаалж байна"
    >
      <div>
        <div className="flex justify-center md:justify-start">
          <SkeletonBlock className="h-7 w-44 rounded-full" />
        </div>
        <div className="mt-5 flex justify-center md:justify-start">
          <SkeletonBlock className="h-12 w-56 sm:h-14" />
        </div>
        <SkeletonBlock className="mt-8 hidden h-8 w-36 md:block" />
      </div>

      <div className="md:bg-card mt-6 md:mt-0 md:rounded-2xl md:p-5">
        {/* The QR leads on a desktop, the app grid on a phone — the skeleton
            reserves what each device will actually get.

            Банкны апп сүлжээ нь `pointer-coarse` дээр л гардаг (`BankApps` →
            `useCanOpenApps`), десктоп дээр хэзээ ч биш. Скелет нь түүнийг
            болзолгүйгээр зурдаг байсан тул хулганатай хэрэглэгч 10 хайрцаг
            амласан зураг хараад, бодит хуудас ирэхэд тэд алга болдог байв. */}
        <SkeletonBlock className="mx-auto hidden size-64 rounded-xl pointer-fine:block" />
        <div className="hidden pointer-coarse:block">
          {[5, 5].map((count, group) => (
            <div key={group} className={group === 0 ? "" : "mt-6"}>
              <SkeletonBlock className="h-3 w-24" />
              <div className="mt-3 grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-5">
                {Array.from({ length: count }).map((_, i) => (
                  <div key={i} className="flex flex-col items-center gap-2">
                    <SkeletonBlock className="size-14 rounded-2xl sm:size-16" />
                    <SkeletonBlock className="h-2.5 w-12" />
                  </div>
                ))}
              </div>
            </div>
          ))}
          <SkeletonBlock className="mx-auto mt-6 size-52 rounded-xl" />
        </div>
        <SkeletonBlock className="mt-6 h-10 w-full rounded-md" />
      </div>
    </div>
  );
}
