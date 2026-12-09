import { Suspense } from "react";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { PackageOpen } from "lucide-react";
import {
  getBaseCollections,
  getCollectionSettings,
} from "@/features/collections/api";
import { CollectionBrowser } from "@/features/collections/components/collection-browser";
import { BuildRoutePanel } from "@/features/collections/components/build-route-panel";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";

/**
 * ISR — collections are public data. Admin writes, orders (revalidateStock)
 * and the sale-boundary cron purge it; хямдралын хилийг
 * `/api/cron/midnight-revalidate` барина.
 */
export const revalidate = 3600;

export const metadata: Metadata = {
  ...pageMetadata("/collections", { title: "Багц" }),
  description:
    "Сонгож бэлдсэн үнэртний багцууд — хэд хэдэн үнэртнийг нэг хэмжээгээр, тусад нь авахаас хямдаар.",
};

export default async function CollectionsPage() {
  const [collections, settings] = await Promise.all([
    getBaseCollections(),
    getCollectionSettings(),
  ]);

  /*
    Хямдралын хувь нь бодит багцуудаас тооцоологдоно — «5%» гэж гараар бичвэл
    админ хямдралаа өөрчлөхөд шууд худал болно. Клиент муж биш ганц тоо
    хүссэн («5-6%» → «5%», 2026-09 UG) тул бүх багцын бүх хэмжээнд баталгаатай
    ХАМГИЙН БАГА хувийг хэлнэ — ингэснээр аль ч багцад хэтрүүлж амлахгүй.
    Хувь мэдэгдэхгүй (бүх багц 0%) үед толгойн өгүүлбэр тоогүйгээр л уншигдана.

    Өмнө нь энд «1 багц · 4 үнэртэн · 5 / 10 / 20ml» гэсэн тоймын мөр байв:
    доорх сүлжээ өөрөө багцуудаа, тэдгээрийн үнэртний тоо, хэмжээг нь
    харуулдаг тул тэр мөр нь нэг дэлгэцэнд ижил зүйлийг хоёр удаа хэлж
    байсан.
  */
  const discountPct = (() => {
    const pcts = collections
      .map((c) => c.discountRange.min)
      .filter((n) => n > 0);
    return pcts.length > 0 ? Math.min(...pcts) : null;
  })();

  return (
    <div className="mx-auto max-w-420 px-4 pt-4 pb-6 md:px-8 md:py-6">
      {/*
        Толгой нь хоёр замыг зэрэг харуулна: дээр нь бэлэн багцууд (энэ
        хуудас өөрөө), доор нь бүтэн өргөнөөр өөрөө үүсгэх banner. Өмнө нь
        панель баруун талд жижгээр зогсож анзаарагддаггүй байв (клиент, 2026-10).
      */}
      <div className="mb-6 space-y-5 md:mb-8">
        <div className="space-y-2">
          <h1
            data-page-title
            className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            Багц
          </h1>
          <p className="text-muted-foreground text-sm text-balance">
            {discountPct
              ? `Багцаар авбал дангаар нь авснаас ${discountPct}% хямд`
              : "Багцаар авбал дангаар нь авснаас хямд"}
          </p>
        </div>
        {settings.customEnabled && (
          <BuildRoutePanel minItems={settings.minItems} />
        )}
      </div>

      {collections.length === 0 ? (
        <EmptyState
          size="lg"
          icon={PackageOpen}
          title="Багц одоогоор алга"
          description="Тун удахгүй онцгой багцууд нэмэгдэнэ."
          action={
            <Button asChild variant="outline">
              <Link href="/catalog">Каталог үзэх</Link>
            </Button>
          }
        />
      ) : (
        // Шүүлт нь URL-д байдаг тул browser нь `useSearchParams` уншина —
        // энэ хуудас ISR-ээр урьдчилан зурагддаг учир Suspense хэрэгтэй.
        // Гарчиг нь дээрх «өөрөө үүсгэх» banner-аас доорх сүлжээг салгана.
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
            Бэлэн багцууд
          </h2>
          <Suspense>
            <CollectionBrowser
              collections={collections}
              customEnabled={settings.customEnabled}
            />
          </Suspense>
        </section>
      )}
    </div>
  );
}
