import { HeadingSkeleton } from "@/components/shared/skeletons";
import { CatalogBodySkeleton } from "@/features/catalog/components/catalog-body-skeleton";

/** «Бүтэн шил» — гарчиг, дараа нь каталогийн бие (таб байхгүй). */
export default function Loading() {
  return (
    <div className="mx-auto max-w-420 px-4 pt-4 pb-8 md:p-8">
      <HeadingSkeleton className="mb-4 lg:mb-2" />
      <CatalogBodySkeleton stacked />
    </div>
  );
}
