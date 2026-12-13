import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  getMaterials,
  getProductCosts,
  getUnitCosts,
} from "@/features/finance/api";
import {
  MaterialsManager,
  ProductCostTable,
  UnitCostList,
} from "@/features/finance/components/cost-managers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Өртөг, материал" };

/**
 * Санхүү → Өртөг, материал (0218): материалын нөөц ба үнэ, сав/нэмэлт
 * барааны өртөг, үнэртний тооллого (слайд 2, 7, 21–24).
 */
export default async function AdminFinanceCostsPage() {
  if (!(await isFeatureEnabled("finance_report"))) notFound();
  const [materials, products, unitCosts, staff] = await Promise.all([
    getMaterials(),
    getProductCosts(),
    getUnitCosts(),
    getStaffUser(),
  ]);
  const canEdit = staff?.role === "super_admin";

  return (
    <div className="space-y-6">
      <Link
        href="/admin/finance"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Санхүү
      </Link>
      <PageHeader
        title="Өртөг, материал"
        description="Тайлангийн барааны ба материалын зардал эндээс бодогдоно."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-5">
            <h2 className="font-medium">Материал</h2>
            <p className="text-muted-foreground text-xs">
              Төлбөр орсон захиалга бүрээс автоматаар хасагдана; цуцлагдвал
              буцна. Захиалгыг хаахгүй — тоолох үед засна.
            </p>
            <MaterialsManager rows={materials} canEdit={canEdit} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3 p-5">
            <h2 className="font-medium">Сав ба нэмэлт барааны өртөг</h2>
            <p className="text-muted-foreground text-xs">
              Худалдан авалт бүртгэгдсэн бол түүний дундаж; үгүй бол энд
              оруулсан дүн. Хоосон шил 0.
            </p>
            <UnitCostList rows={unitCosts} canEdit={canEdit} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="font-medium">Үнэртний өртөг ба тооллого</h2>
          <p className="text-muted-foreground text-xs">
            1ml-ийн өртөг нөөц нөхөх бүрт дундажлагдана (Тайлан 11.11, Арга 1).
            Шинэ тайланг эхлүүлэхийн өмнө тоолсон үлдэгдэл ба өртгөө оруулна.
          </p>
          <ProductCostTable rows={products} canEdit={canEdit} />
        </CardContent>
      </Card>
    </div>
  );
}
