import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  getPackagingMaterials,
  getPackagingOptions,
} from "@/features/packaging/admin-api";
import { PackagingOptionManager } from "@/features/packaging/components/admin/packaging-option-manager";

export const dynamic = "force-dynamic";

export const metadata = { title: "Бэлгийн боолт" };

/**
 * Админ → Каталог → Бэлгийн боолт (0226). Checkout-ийн боолтын сонголт —
 * бараа биш, «Материалын нөөц»-ийн материалаас бүрдэнэ. Туг хаалттай бол 404.
 */
export default async function AdminPackagingPage() {
  if (!(await isFeatureEnabled("packaging_options"))) notFound();
  const [options, materials] = await Promise.all([
    getPackagingOptions(),
    getPackagingMaterials(),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Бэлгийн боолт"
        tip="Хэрэглэгч захиалга хийхдээ сонгох бэлгийн боолт. Сонгоход боолтын үнэ захиалгын дүн дээр нэмэгдэж, орох материалууд нь нөөцөөс хасагдана."
      />
      {materials.length === 0 && (
        <p className="bg-muted/60 rounded-md px-3 py-2 text-sm">
          Эхлээд{" "}
          <Link href="/admin/bottles" className="underline underline-offset-4">
            Материалын нөөц
          </Link>
          -д хайрцаг, боолтын материалаа нэмнэ үү.
        </p>
      )}
      <PackagingOptionManager options={options} materials={materials} />
    </div>
  );
}
