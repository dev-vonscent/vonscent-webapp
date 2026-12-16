import type { Metadata } from "next";
import { MarkSeen } from "@/components/shared/mark-seen";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getShopExtras } from "@/features/extras/api";
import { getActiveBrands } from "@/features/taxonomy/api";
import { ExtrasCatalog } from "@/features/extras/components/extras-catalog";
import { EXTRA_SECTION, extraSection } from "@/features/extras/lib/sections";
import { FilterQueryProvider } from "@/features/catalog/components/use-filter-query";

/**
 * ISR 1 цаг — main-ий дүрэм (#279). Хүлээхгүй: үлдэгдэл `stock` tag-аар
 * (захиалга бүр), админы бичилт `revalidatePublic()`, арга хэмжээний хил
 * шөнийн cron. Таб, шүүлт нь client дээр — `searchParams` уншихгүй (ISR).
 */
export const revalidate = 3600;

export const metadata: Metadata = {
  ...pageMetadata("/extras"),
  title: EXTRA_SECTION.extras.title,
  description:
    "Бэлгийн сав, грамын сав, шприц, хоосон болон үлдэгдэлтэй үнэртний шил.",
};

/**
 * «Нэмэлт бараа» (2026-12 UX) — «Дагалдах хэрэгсэл», «Хоосон шил»,
 * «Үлдэгдэлтэй шил» гурван таб. `(list)` бүлэг нь энэ хуудасны
 * `loading.tsx`-ийг `/extras/[slug]`-д нөлөөлүүлэхгүйн тулд.
 * Хуучин `/accessories`, `/extras?cat=` нь next.config-ийн redirect.
 * Туг `extras_shop` хаалттай бол 404.
 */
export default async function ExtrasPage() {
  if (!(await isFeatureEnabled("extras_shop"))) notFound();
  const [all, brandRows] = await Promise.all([
    getShopExtras(),
    getActiveBrands(),
  ]);
  const items = all.filter((e) => extraSection(e) === "extras");
  const brandLogos = Object.fromEntries(
    brandRows.map((b) => [b.name, b.logoUrl]),
  );
  return (
    <FilterQueryProvider shallow>
      <div className="mx-auto max-w-420 px-4 pt-4 pb-8 md:p-8">
        <div className="mb-3 lg:mb-6">
          <h1 data-page-title className="text-3xl font-semibold tracking-tight">
            {EXTRA_SECTION.extras.title}
          </h1>
        </div>
        <MarkSeen seenKey="extras" />
        <ExtrasCatalog items={items} brandLogos={brandLogos} />
      </div>
    </FilterQueryProvider>
  );
}
