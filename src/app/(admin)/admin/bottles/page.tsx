import type { Metadata } from "next";
import { getBottleStock } from "@/features/admin/api";
import { BottleStockManager } from "@/features/admin/components/bottle-stock-manager";
import { PageHeader } from "@/components/shared/page-header";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getVialOptions } from "@/features/extras/admin-api";
import { VialStockManager } from "@/features/extras/components/admin/vial-stock-manager";
import { getPackagingMaterials } from "@/features/packaging/admin-api";
import { PackagingMaterialManager } from "@/features/packaging/components/admin/packaging-material-manager";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await isFeatureEnabled("packaging_options"))
      ? "Материалын нөөц"
      : "Савны нөөц",
  };
}

/**
 * Хоосон декант савны нөөц (0095) ба туг `packaging_options` нээлттэй үед
 * боолтын материал (0225) — «Материалын нөөц».
 *
 * Сав нь ml бүрт гурван өнгөтэй ирдэг ба өнгө нь барааны хүйсээр
 * хуваарилагддаг. Нэг өнгө/хэмжээ дуусахад админ энд хааж, дэлгүүрийн бүх
 * холбогдох бараа тэр хэмжээгээрээ зарагдахаа болино. Захиалгын
 * «Түгжигдсэн мл» (reserved_ml)-ээс тусдаа ойлголт.
 */
export default async function AdminBottlesPage() {
  const [vialsOn, packagingOn] = await Promise.all([
    isFeatureEnabled("vial_inventory"),
    isFeatureEnabled("packaging_options"),
  ]);
  const vialSection = await renderVials(vialsOn);
  if (!packagingOn) {
    return (
      <div className="space-y-6">
        <PageHeader title="Савны нөөц" description={vialSection.description} />
        {vialSection.body}
      </div>
    );
  }
  const materials = await getPackagingMaterials();
  return (
    <div className="space-y-8">
      <PageHeader
        title="Материалын нөөц"
        description="Декант сав ба бэлгийн боолтын материал. Checkout-ийн боолтын сонголт эдгээр материалаас бүрдэж, сонгогдоход нөөцөөс нь хасагдана."
      />
      <section className="space-y-3">
        <div>
          <h2 className="font-medium">Сав</h2>
          <p className="text-muted-foreground text-xs">
            {vialSection.description}
          </p>
        </div>
        {vialSection.body}
      </section>
      <PackagingMaterialManager materials={materials} />
    </div>
  );
}

async function renderVials(vialsOn: boolean) {
  // Савны тоон нөөц (0145/0152, туг `vial_inventory`) — ширхэгээр тоолно.
  if (vialsOn) {
    const vials = await getVialOptions();
    return {
      description:
        "Нүдэнд зарах боломжтой тоо. Дарж нийт тоо, хязгаар, хөдөлгөөнийг харна. Тоо оруулаагүй сав хязгааргүй зарагдана.",
      body: <VialStockManager vials={vials} />,
    };
  }
  const { cells, overrides, migrated, countsReady } = await getBottleStock();
  return {
    description:
      "Хоосон савны өнгө (хүйс) × хэмжээ. Хаасан хослол дэлгүүр дээр шууд идэвхгүй болно.",
    body: (
      <BottleStockManager
        cells={cells}
        overrides={overrides}
        migrated={migrated}
        countsReady={countsReady}
      />
    ),
  };
}
