"use client";

import * as React from "react";
import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedTabs } from "@/components/shared/segmented-tabs";
import { useFilterQuery } from "@/features/catalog/components/use-filter-query";
import type { BrandLogos } from "@/features/products/components/brand-marquee";
import { cn } from "@/lib/utils";
import type { ShopExtraListItem } from "../api";
import {
  EXTRAS_TABS,
  EXTRAS_TAB_LABEL,
  EXTRAS_TAB_SHORT,
  type ExtrasTab,
  brandCounts,
  countExtrasTabs,
  extrasTab,
  filterBottles,
  hasBottleFilter,
  parseBottleFilters,
  resolveExtrasTab,
} from "../lib/sections";
import {
  EXTRA_SORT_OPTIONS,
  LEFTOVER_SORT_OPTIONS,
  parseExtraSort,
  sortExtras,
} from "../lib/sort";
import {
  BottleFilterPanel,
  clearedFilters,
  FilteredListing,
  ProgressiveGrid,
} from "./extras-listing";
import { STICKY_GAP_COVER } from "./sticky-gap";

/**
 * «Нэмэлт бараа» (`/extras`) — гурван таб, mobile-first:
 *
 *   [Хэрэгсэл 8 | Хоосон шил 100 | Үлдэгдэлтэй 3]   ← утсан дээр sticky
 *   Дагалдах хэрэгсэл: шүүлтүүргүй, шууд grid (бараа цөөн).
 *   Хоосон шил:        брэнд, хайлт, «Зөвхөн байгаа», эрэмбэ.
 *   Үлдэгдэлтэй шил:   брэнд, хайлт, «Зөвхөн байгаа», эрэмбэ (+ үлдэгдлээр).
 *
 * Таб нь URL-д (`?type=`), өгөгдөл нэг удаа ирж client дээр шүүгдэнэ — таб
 * шууд солигдоно. Брэнд, хайлт табаас табад дагана (шилний хоёр таб).
 */
export function ExtrasCatalog({
  items,
  brandLogos,
}: {
  items: ShopExtraListItem[];
  brandLogos: BrandLogos;
}) {
  const { searchParams, setMany } = useFilterQuery();
  const topRef = React.useRef<HTMLDivElement>(null);

  const totals = countExtrasTabs(items);
  const tab = resolveExtrasTab(searchParams.get("type"), totals);

  if (!tab) {
    return (
      <EmptyState
        size="lg"
        className="mt-6"
        icon={PackageSearch}
        title="Нэмэлт бараа удахгүй нэмэгдэнэ"
        description="Дагалдах хэрэгсэл, хоосон болон үлдэгдэлтэй шил энд гарна. Тэр хооронд үнэртнүүдээ сонирхоорой."
        action={
          <Button asChild variant="outline">
            <Link href="/catalog">Үнэртэн үзэх</Link>
          </Button>
        }
      />
    );
  }

  // Гурван таб ҮРГЭЛЖ — бараагүй нь хоосон төлөвтэй. Таб алга болж
  // гарах нь хаана юу байдгийг ойлгоход саад (шаардлага: 3 таб).
  const tabs = EXTRAS_TABS;
  // URL-гүй үеийн таб — бараатай эхнийх.
  const defaultTab = resolveExtrasTab(null, totals);
  const ofTab = (t: ExtrasTab) => items.filter((e) => extrasTab(e) === t);

  const selectTab = (t: ExtrasTab) => {
    if (t === tab) return;
    // Шүүлт, эрэмбэ таб бүрт тусдаа: хоосон шилэнд сонгосон брэнд
    // үлдэгдэлтэй шилийг давхар шүүдэг байв (клиент, 2026-12). Эрэмбэ ч
    // табаас хамаарна («Их үлдэгдэлтэй» зөвхөн үлдэгдэлтэйд).
    setMany({
      ...clearedFilters(),
      type: t === defaultTab ? undefined : t,
      sort: undefined,
    });
    // Доош гүйлгэсэн байхад таб солиход жагсаалтын эхэнд буцна.
    const top = topRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top, behavior: "instant" });
  };

  return (
    <>
      <div ref={topRef} />
      {/* Утсан дээр таб sticky (100+ хоосон шил гүйлгэж байгаад шилжинэ). */}
      <div
        className={cn(
          "bg-background sticky top-(--header-offset) z-20 -mx-4 px-4 py-2 transition-[top] duration-300 ease-out md:mx-0 md:px-0 lg:static lg:py-0",
          STICKY_GAP_COVER,
          "lg:before:hidden",
        )}
      >
        <SegmentedTabs
          label="Нэмэлт барааны төрөл"
          size="md"
          tabs={tabs.map((t) => ({
            value: t,
            label: EXTRAS_TAB_LABEL[t],
            short: EXTRAS_TAB_SHORT[t],
          }))}
          value={tab}
          onChange={selectTab}
          className="md:max-w-md"
        />
      </div>

      {/* Таб солигдоход агуулга зөөлөн гарна (reduced-motion-д шууд). */}
      <div
        key={tab}
        role="tabpanel"
        aria-label={EXTRAS_TAB_LABEL[tab]}
        className="animate-in fade-in mt-2 duration-300 motion-reduce:animate-none lg:mt-4"
      >
        {totals[tab] === 0 ? (
          <EmptyState
            size="lg"
            className="mt-6"
            icon={PackageSearch}
            title={`${EXTRAS_TAB_LABEL[tab]} одоогоор алга`}
            description="Удахгүй шинээр нэмэгдэнэ. Бусад төрлөөс сонирхоорой."
            action={
              defaultTab && defaultTab !== tab ? (
                <Button variant="outline" onClick={() => selectTab(defaultTab)}>
                  {EXTRAS_TAB_LABEL[defaultTab]} харах
                </Button>
              ) : undefined
            }
          />
        ) : tab === "accessories" ? (
          <div className="mt-6">
            <ProgressiveGrid wide items={ofTab(tab)} />
          </div>
        ) : (
          <BottleTab
            tab={tab}
            items={ofTab(tab)}
            brandLogos={brandLogos}
            elsewhere={tabs.find(
              (t) => t !== tab && t !== "accessories" && totals[t] > 0,
            )}
            elsewhereCount={(t) => totals[t]}
            onSelectTab={selectTab}
          />
        )}
      </div>
    </>
  );
}

/** «Хоосон шил», «Үлдэгдэлтэй шил» — ижил шүүлтүүр, өөр эрэмбэ. */
function BottleTab({
  tab,
  items,
  brandLogos,
  elsewhere,
  elsewhereCount,
  onSelectTab,
}: {
  tab: Exclude<ExtrasTab, "accessories">;
  items: ShopExtraListItem[];
  brandLogos: BrandLogos;
  /** Ижил шүүлтээр бараатай нөгөө шилний таб. */
  elsewhere: ExtrasTab | undefined;
  elsewhereCount: (t: ExtrasTab) => number;
  onSelectTab: (t: ExtrasTab) => void;
}) {
  const { searchParams } = useFilterQuery();
  const filters = parseBottleFilters(searchParams);
  const sortOptions =
    tab === "leftover" ? LEFTOVER_SORT_OPTIONS : EXTRA_SORT_OPTIONS;
  const sort = parseExtraSort(searchParams.get("sort"), sortOptions);
  // Сонгосон брэнд энэ табад байхгүй ч chip-ээ үлдээнэ — арилгаж болдог.
  const brands = brandCounts(items);
  for (const b of filters.brands)
    if (!brands.some((x) => x.brand === b)) brands.push({ brand: b, count: 0 });

  return (
    <FilteredListing
      items={sortExtras(filterBottles(items, filters), sort)}
      panel={({ showClear }) => (
        <BottleFilterPanel
          brands={brands}
          brandLogos={brandLogos}
          showClear={showClear}
        />
      )}
      sortOptions={sortOptions}
      noun="шил"
      hasFilter={hasBottleFilter(filters)}
      emptyTitle="Энэ шүүлтээр шил олдсонгүй"
      emptyAction={
        elsewhere ? (
          <Button onClick={() => onSelectTab(elsewhere)}>
            {EXTRAS_TAB_LABEL[elsewhere]} харах ({elsewhereCount(elsewhere)})
          </Button>
        ) : undefined
      }
      resetKey={`${tab}|${searchParams.toString()}`}
    />
  );
}
