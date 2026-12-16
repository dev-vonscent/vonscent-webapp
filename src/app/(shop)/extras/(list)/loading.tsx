import { SkeletonBlock } from "@/components/shared/skeletons";
import { CatalogBodySkeleton } from "@/features/catalog/components/catalog-body-skeleton";

/**
 * «Нэмэлт бараа» — гарчиг, таб мөр, табын тайлбар, каталогийн бие.
 * `(list)` бүлэгт тул `/extras/[slug]`-ийн skeleton-д нөлөөлөхгүй.
 */
export default function Loading() {
  return (
    <div className="mx-auto max-w-420 px-4 pt-4 pb-8 md:p-8">
      <SkeletonBlock className="mb-3 h-8 w-48 lg:mb-6" />
      <SkeletonBlock className="my-2 h-12 w-full rounded-xl md:max-w-xl lg:my-0" />
      <SkeletonBlock className="mt-3 h-4 w-64 lg:mt-5" />
      <CatalogBodySkeleton stacked />
    </div>
  );
}
