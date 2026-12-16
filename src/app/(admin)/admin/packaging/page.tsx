import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getPackagingOptions } from "@/features/packaging/admin-api";
import { PackagingOptionManager } from "@/features/packaging/components/admin/packaging-option-manager";

export const dynamic = "force-dynamic";

export const metadata = { title: "Бэлгийн боолт" };

/**
 * Админ → Каталог → Бэлгийн боолт (0225). Checkout-ийн боолтын сонголт —
 * бараа биш, боолт бүр өөрийн нэгж өртөг, зарах үнэ, нөөцтэй.
 * Туг хаалттай бол 404.
 */
export default async function AdminPackagingPage() {
  if (!(await isFeatureEnabled("packaging_options"))) notFound();
  const options = await getPackagingOptions();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Бэлгийн боолт"
        tip="Хэрэглэгч захиалга хийхдээ сонгох бэлгийн боолт. Сонгоход зарах үнэ нь захиалгын дүн дээр нэмэгдэж, нөөцөөс 1 ширхэг хасагдана. Нөөц дууссан боолт checkout-д харагдахгүй."
      />
      <PackagingOptionManager options={options} />
    </div>
  );
}
