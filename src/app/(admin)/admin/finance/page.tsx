import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { ubToday } from "@/features/admin/lib/date-range";
import {
  getFinanceExpenses,
  getFinanceReport,
  getPackagingReport,
} from "@/features/finance/api";
import { PackagingReportTable } from "@/features/finance/components/packaging-report";
import {
  isMonthKey,
  monthLabel,
  shiftMonth,
  signedPrice,
  type MonthKey,
} from "@/features/finance/lib/report";
import {
  CostStructure,
  DeliveryStats,
  FinanceLinesTable,
  MarketingBreakdown,
  ProductProfitTable,
  UnpricedNotice,
} from "@/features/finance/components/finance-tables";
import { ExpenseManager } from "@/features/finance/components/expense-manager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Санхүү" };

/**
 * Санхүүгийн тайлан v2 (0218, туг `finance_report`) — клиентийн «Тайлан
 * 11.11»: сарын ашиг-алдагдал, зардлын бүтэц, маркетинг, хүргэлт, гараар
 * оруулах зардал, барааны ашиг.
 */
export default async function AdminFinancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  if (!(await isFeatureEnabled("finance_report"))) notFound();
  const { month: raw } = await searchParams;
  const current: MonthKey = ubToday().slice(0, 7);
  const month: MonthKey = isMonthKey(raw) ? raw : current;

  const packagingOn = await isFeatureEnabled("packaging_options");
  const [{ report, products }, expenses, staff, packaging] = await Promise.all([
    getFinanceReport(month),
    getFinanceExpenses(),
    getStaffUser(),
    // Бэлгийн боолт (0226) — орлого нь борлуулалтад, өртөг нь материалд
    // аль хэдийн орсон; энэ нь задаргаа.
    packagingOn ? getPackagingReport(month) : Promise.resolve(null),
  ]);
  const canEdit = staff?.role === "super_admin";
  const label = monthLabel(month);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Санхүү"
        description={`${label} — борлуулалтаас цэвэр ашиг хүртэл`}
        actions={
          <Button asChild variant="secondary" size="sm">
            <Link href="/admin/finance/costs">
              <Calculator className="size-4" /> Өртөг, материал
            </Link>
          </Button>
        }
      />

      <nav aria-label="Сар сонгох" className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" className="size-9">
          <Link
            href={`/admin/finance?month=${shiftMonth(month, -1)}`}
            aria-label="Өмнөх сар"
          >
            <ChevronLeft />
          </Link>
        </Button>
        <span className="min-w-36 text-center font-medium">{label}</span>
        {month < current ? (
          <Button asChild variant="ghost" size="icon" className="size-9">
            <Link
              href={`/admin/finance?month=${shiftMonth(month, 1)}`}
              aria-label="Дараагийн сар"
            >
              <ChevronRight />
            </Link>
          </Button>
        ) : (
          <span className="size-9" />
        )}
        {month !== current && (
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/finance">Энэ сар</Link>
          </Button>
        )}
      </nav>

      {!report ? (
        <Card>
          <CardContent className="text-muted-foreground p-5 text-sm">
            Тайланг ачаалж чадсангүй. Хуудсаа дахин ачаална уу.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Борлуулалт" value={report.sales} />
            <Stat label="Орлого" value={report.revenue} />
            <Stat label="Цэвэр ашиг" value={report.netProfit} />
            <Stat label="Боломжит ашиг" value={report.potentialProfit} />
          </div>

          <UnpricedNotice items={report.unpriced ?? []} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-medium">Ашиг-алдагдлын задаргаа</h2>
                <FinanceLinesTable
                  report={report}
                  caption={`Ашиг-алдагдал — ${label}`}
                />
                <ul className="text-muted-foreground space-y-1 text-xs">
                  <li>
                    Борлуулалт нь купон, V point хассан бэлэн төлөлт
                    (хүргэлтгүй). Купон ба V point маркетингийн зардалд ч орох
                    тул Цэвэр ашгаас хоёр дахь удаагаа хасагдана — Боломжит ашиг
                    үүнийг буцааж нэмнэ.
                  </li>
                  <li>
                    Барааны зардал = зарагдсан ml × 1ml-ийн дундаж өртөг (нөөц
                    нөхөгдөх бүрт дундажлагдана), төлбөр орсон мөчийнхөөр.
                  </li>
                  <li>
                    Буцаалтыг буцаасан өдрөөр нь хасна. Буцаалтын нэмэлт зардал
                    (авчрах хүргэлт г.м.) тайланд орохгүй.
                  </li>
                </ul>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardContent className="space-y-4 p-5">
                  <h2 className="font-medium">Зардлын бүтэц</h2>
                  <CostStructure report={report} />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <h2 className="font-medium">Гараар оруулсан зардал</h2>
                  <ExpenseManager
                    month={month}
                    expenses={expenses}
                    canEdit={canEdit}
                  />
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-medium">Маркетингийн зардал</h2>
                <MarketingBreakdown report={report} />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-medium">Хүргэлт</h2>
                <DeliveryStats report={report} />
              </CardContent>
            </Card>
          </div>

          {packaging && (
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-medium">
                  Бэлгийн боолт{" "}
                  <span className="text-muted-foreground text-xs font-normal">
                    (захиалгын үеийн үнэ, өртгөөр)
                  </span>
                </h2>
                <PackagingReportTable report={packaging} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-medium">
                Барааны ашиг{" "}
                <span className="text-muted-foreground text-xs font-normal">
                  (жагсаалтын үнээр, бэлэг ба шагналгүй)
                </span>
              </h2>
              {products ? (
                <ProductProfitTable
                  products={products}
                  caption={`Барааны ашиг — ${label}`}
                />
              ) : (
                <p className="text-muted-foreground text-sm">
                  Барааны ашгийг ачаалж чадсангүй. Хуудсаа дахин ачаална уу.
                </p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="p-4 sm:p-5">
        <p
          className={`font-serif text-xl font-semibold tabular-nums sm:text-2xl ${
            value < 0 ? "text-destructive" : ""
          }`}
        >
          {signedPrice(value)}
        </p>
        <p className="text-muted-foreground text-sm">{label}</p>
      </CardContent>
    </Card>
  );
}
