import type { Metadata } from "next";
import { MarkSeen } from "@/components/shared/mark-seen";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getBottleFacets, getShopExtras } from "@/features/extras/api";
import { getActiveBrands } from "@/features/taxonomy/api";
import { SealedCatalog } from "@/features/extras/components/sealed-catalog";
import { EXTRA_SECTION, extraSection } from "@/features/extras/lib/sections";
import { FilterQueryProvider } from "@/features/catalog/components/use-filter-query";

/**
 * ISR 1 цаг — main-ий дүрэм (#279). Хүлээхгүй: үлдэгдэл `stock` tag-аар
 * (захиалга бүр), админы бичилт `revalidatePublic()`, арга хэмжээний хил
 * шөнийн cron. Хугацаа нь апп-аас гадуурх бичилтийн хамгаалалт л.
 * Шүүлт, эрэмбэ нь client дээр (`SealedCatalog`) — жагсаалт л cache-тэй.
 */
export const revalidate = 3600;

export const metadata: Metadata = {
  ...pageMetadata("/bottles"),
  title: EXTRA_SECTION.bottles.title,
  description:
    "Нээгээгүй, лацтай бүтэн үнэртэн — брэнд, хүйсээр нь хайж олоорой.",
};

/**
 * «Бүтэн үнэртэн» (`/bottles`) — тусдаа хуудас (2026-12 UX). Хоосон, үлдэгдэлтэй шил нь
 * «Нэмэлт бараа» (`/extras`)-ны таб; хуучин `/bottles?type=empty|leftover`
 * холбоос next.config-ийн redirect-ээр тийш. Туг `extras_shop` хаалттай бол 404.
 */
export default async function BottlesPage() {
  if (!(await isFeatureEnabled("extras_shop"))) notFound();
  const [all, facets, brandRows] = await Promise.all([
    getShopExtras(),
    getBottleFacets(),
    getActiveBrands(),
  ]);
  const items = all
    .filter((e) => extraSection(e) === "bottles")
    .map((e) => ({ ...e, facets: facets.get(e.id) ?? null }));
  // Каталогтой ижил брэндийн лого.
  const brandLogos = Object.fromEntries(
    brandRows.map((b) => [b.name, b.logoUrl]),
  );
  return (
    <FilterQueryProvider shallow>
      <div className="mx-auto max-w-420 px-4 pt-4 pb-8 md:p-8">
        <div className="mb-4 lg:mb-2">
          <h1 data-page-title className="text-3xl font-semibold tracking-tight">
            {EXTRA_SECTION.bottles.title}
          </h1>
        </div>
        <MarkSeen seenKey="bottles" />
        <SealedCatalog items={items} brandLogos={brandLogos} />
      </div>
    </FilterQueryProvider>
  );
}
