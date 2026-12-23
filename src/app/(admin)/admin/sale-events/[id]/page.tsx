import { notFound } from "next/navigation";
import { z } from "zod";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { isImageGenConfigured } from "@/lib/env";
import { getHeroEventOptions, getHeroesAdmin } from "@/features/heroes/api";
import {
  getSaleEventAdmin,
  getSaleEventBundleOptions,
  getSaleEventProductOptions,
} from "@/features/sale-events/api";
import { getCollectionSettings } from "@/features/collections/api";
import { EventStudio } from "@/features/sale-events/components/studio/event-studio";
import { linkedBannerRow } from "@/features/sale-events/components/studio/studio-banner";
import { getSaleEventResults } from "@/features/sale-results/server";
import { SaleResultsCard } from "@/features/sale-results/components/sale-results-card";

export const dynamic = "force-dynamic";

export const metadata = { title: "Арга хэмжээ" };

/**
 * Арга хэмжээний студи — засах / тойм (studio-ux.md D1, §8.1). Баннер нь
 * `heroes.sale_event_id`-аар холбогдсон мөр (`hero_admin` нээлттэй үед).
 */
export default async function SaleEventStudioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  if (!(await isFeatureEnabled("sale_events"))) notFound();

  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) notFound();

  const heroAdmin = await isFeatureEnabled("hero_admin");
  // 16.7 — туг хаалттай бол багцын сонгогч огт уншигдахгүй.
  const bundlesOn = await isFeatureEnabled("sale_event_bundles");
  const [row, products, heroes, heroEvents, bundleOptions, collectionSettings] =
    await Promise.all([
      getSaleEventAdmin(id.data),
      getSaleEventProductOptions(),
      heroAdmin ? getHeroesAdmin() : [],
      heroAdmin ? getHeroEventOptions() : [],
      bundlesOn ? getSaleEventBundleOptions() : [],
      bundlesOn ? getCollectionSettings() : null,
    ]);
  if (!row) notFound();
  const linked = linkedBannerRow(heroes, row.id);
  // Хүсэлтийн цаг (force-dynamic) — төлөв эхний render-т хоёр талд ижил.
  const now = new Date().getTime();
  // Эхэлсэн арга хэмжээнд л (эхлээгүй бол null).
  const results = row.isActive
    ? await getSaleEventResults({
        name: row.name,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        collectionIds: (row.collections ?? []).map((c) => c.collectionId),
        now,
      })
    : null;

  return (
    // `key` нь зөвхөн id: хадгалалт бүрийн дараах `router.refresh()` (PR #289)
    // студийг дахин эхлүүлж бичиж буй засвар, нийтэлсэн төлвийг арилгахгүй.
    // Зогсоох г.м. серверийн төлвийг hook өөрөө локалаар шинэчилнэ.
    <EventStudio
      key={row.id}
      row={row}
      products={products}
      bundleOptions={bundleOptions}
      bundleStep={collectionSettings?.roundTo ?? 100}
      bannerRow={linked.row}
      bannerOthers={linked.others}
      heroes={heroes}
      heroEvents={heroEvents}
      aiConfigured={isImageGenConfigured}
      initialStep={(await searchParams).step}
      now={now}
      results={results && <SaleResultsCard results={results} />}
    />
  );
}
