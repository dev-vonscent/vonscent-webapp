"use client";

import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { useFilterQuery } from "@/features/catalog/components/use-filter-query";
import type { BrandLogos } from "@/features/products/components/brand-marquee";
import type { BottleListItem } from "../api";
import {
  brandCounts,
  filterBottles,
  hasBottleFilter,
  parseBottleFilters,
} from "../lib/sections";
import { EXTRA_SORT_OPTIONS, parseExtraSort, sortExtras } from "../lib/sort";
import { BottleFilterPanel, FilteredListing } from "./extras-listing";

/**
 * «Бүтэн шил» (`/bottles`) — нээгээгүй, лацтай шил. Шүүлтүүр: брэнд, хүйс,
 * хайлт, «Зөвхөн байгаа бараа», эрэмбэ. Улирал, үнэрийн төрөл, үнийн муж
 * хасагдсан (2026-12 UX): шил цөөн, нарийн шүүлт хоосон илэрц үүсгэдэг.
 * Бүх шил нэг cache-тэй уншилтаар ирж client дээр шүүгдэнэ.
 */
export function SealedCatalog({
  items,
  brandLogos,
}: {
  items: BottleListItem[];
  brandLogos: BrandLogos;
}) {
  const { searchParams } = useFilterQuery();
  const filters = parseBottleFilters(searchParams);
  const sort = parseExtraSort(searchParams.get("sort"), EXTRA_SORT_OPTIONS);

  if (items.length === 0) {
    return (
      <EmptyState
        size="lg"
        className="mt-6"
        icon={PackageSearch}
        title="Бүтэн үнэртэн удахгүй нэмэгдэнэ"
        description="Нээгээгүй, лацтай шил энд гарна. Тэр хооронд декант үнэртнүүдээ сонирхоорой."
        action={
          <Button asChild variant="outline">
            <Link href="/catalog">Үнэртэн үзэх</Link>
          </Button>
        }
      />
    );
  }

  // Сонгосон брэнд жагсаалтад байхгүй ч chip-ээ үлдээнэ — арилгаж болдог.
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
          showGender
          showClear={showClear}
        />
      )}
      sortOptions={EXTRA_SORT_OPTIONS}
      noun="шил"
      hasFilter={hasBottleFilter(filters)}
      emptyTitle="Энэ шүүлтээр шил олдсонгүй"
      resetKey={searchParams.toString()}
    />
  );
}
