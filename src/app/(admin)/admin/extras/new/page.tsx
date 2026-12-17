import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  getAdminExtra,
  getExtraCategories,
  getVialOptions,
} from "@/features/extras/admin-api";
import {
  ExtraCategoryTiles,
  MODE_TITLE,
} from "@/features/extras/components/admin/extra-category-tiles";
import { ExtraForm } from "@/features/extras/components/admin/extra-form";
import { SealedSourcePicker } from "@/features/extras/components/admin/sealed-source-picker";
import {
  getActiveBrands,
  getActiveConcentrations,
  getScentFamilies,
} from "@/features/taxonomy/api";
import { BOTTLE_KIND, bottleKind } from "@/features/extras/lib/bottle-kind";

export const dynamic = "force-dynamic";

export const metadata = { title: "Нэмэлт бараа нэмэх" };

/**
 * Шинэ нэмэлт бараа: эхлээд ангиллын tile (`?cat=` сонгогдоогүй үед),
 * дараа нь тухайн ангилал+горимын маягт (plan §7.2). Олон горимтой
 * ангилалд («Шилтэй ус») горим `?mode=`-оор заавал.
 */
export default async function NewExtraPage({
  searchParams,
}: {
  searchParams: Promise<{
    cat?: string;
    mode?: string;
    from?: string;
    group?: string;
    source?: string;
  }>;
}) {
  if (!(await isFeatureEnabled("extras_shop"))) notFound();
  const {
    cat,
    mode: modeParam,
    from,
    group,
    source: sourceParam,
  } = await searchParams;
  const accessoriesOnly = group === "accessory";
  // «Дахин нийтлэх»: зөвхөн зарагдсан үлдэгдэлтэй шилээс (plan §18.4).
  const source =
    from && /^[0-9a-f-]{36}$/i.test(from) ? await getAdminExtra(from) : null;
  const relistFrom =
    source?.mode === "leftover_liquid" &&
    source.leftover?.lockState === "committed"
      ? source
      : null;
  const [categories, vialsOn] = await Promise.all([
    getExtraCategories(),
    isFeatureEnabled("vial_inventory"),
  ]);
  const category = categories.find((c) => c.slug === cat);
  const mode =
    category?.modes.length === 1
      ? category.modes[0]!.mode
      : category?.modes.find((m) => m.mode === modeParam)?.mode;
  // Грамын сав нь савны тоон нөөцтэй л утгатай (plan §7.2).
  const blocked = mode === "shared_vial" && !vialsOn;
  const kind = category && mode ? bottleKind(category.slug, mode) : null;
  // Бүтэн үнэртэн: эхлээд «каталогт байгаа / байхгүй» (0230).
  const sealedSource =
    sourceParam === "catalog" || sourceParam === "custom"
      ? sourceParam
      : undefined;
  const pickSource =
    kind === "sealed" && !sealedSource && !relistFrom && !blocked;
  const [brands, concentrations, families] =
    kind === "sealed" && sealedSource === "custom"
      ? await Promise.all([
          getActiveBrands(),
          getActiveConcentrations(),
          getScentFamilies(),
        ])
      : [[], [], []];

  return (
    <div className="space-y-6">
      <Link
        href="/admin/extras"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Нэмэлт бараа
      </Link>
      {pickSource ? (
        <>
          <PageHeader title="Бүтэн үнэртэн нэмэх" />
          <SealedSourcePicker />
        </>
      ) : !category || !mode || blocked ? (
        <>
          <PageHeader
            title={
              accessoriesOnly
                ? "Ямар дагалдах хэрэгсэл нэмэх вэ?"
                : "Ямар бараа нэмэх вэ?"
            }
          />
          <ExtraCategoryTiles
            categories={categories}
            vialsOn={vialsOn}
            accessoriesOnly={accessoriesOnly}
          />
        </>
      ) : (
        <>
          <PageHeader
            title={
              relistFrom
                ? `${relistFrom.name} — дахин нийтлэх`
                : `${kind ? BOTTLE_KIND[kind].title : category.modes.length > 1 ? MODE_TITLE[mode] : category.name} нэмэх`
            }
            description={
              relistFrom ? (
                "Өмнөх шилний мэдээллийг хуулсан. Үлдсэн хэмжээ, үнээ шинээр бичнэ үү — хадгалахад хуучин шил архивлагдана."
              ) : sealedSource ? (
                <>
                  {sealedSource === "catalog"
                    ? "Каталогт байгаа үнэртэн."
                    : "Каталогт байхгүй үнэртэн."}{" "}
                  <Link
                    href="/admin/extras/new?cat=bottled&mode=local_quantity"
                    className="text-foreground underline underline-offset-4"
                  >
                    Солих
                  </Link>
                </>
              ) : undefined
            }
          />
          <ExtraForm
            category={category}
            mode={mode}
            source={sealedSource}
            brands={brands}
            concentrations={concentrations}
            families={families}
            extra={null}
            relistFrom={relistFrom}
            vials={mode === "shared_vial" ? await getVialOptions() : []}
          />
        </>
      )}
    </div>
  );
}
