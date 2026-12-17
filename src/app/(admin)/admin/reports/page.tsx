import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Download, FileText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  getReportData,
  getStockOverview,
  type ReportRange,
} from "@/features/admin/api";
import {
  SalesSeriesChart,
  StockBarChart,
} from "@/features/admin/components/report-charts";
import { DateRangeFilter } from "@/features/admin/components/date-range-filter";
import { FinanceBreakdown } from "@/features/admin/components/finance-breakdown";
import {
  ReportExtras,
  ReportVials,
} from "@/features/admin/components/report-extras";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  REPORT_DATE_PRESETS,
  bucketLabel,
  elapsedRangeDays,
  fillDaySeries,
  presetIsAmbiguous,
  rangeSummary,
  ubToday,
} from "@/features/admin/lib/date-range";
import { PageHeader } from "@/components/shared/page-header";
import { formatNumber, formatPrice } from "@/lib/format";

/** Графикт харуулах «хамгийн бага үлдэгдэлтэй» барааны тоо. */
const REPORT_STOCK_LIMIT = 10;

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; preset?: string }>;
}) {
  const { from, to, preset } = await searchParams;
  // Анхдагч муж нь «Энэ сар». «Бүх хугацаа»-г chip нь `preset=all`-аар
  // тодорхой бичдэг тул огноогүй URL нь зөвхөн «анхдагч» гэсэн утгатай.
  if (!from && !to && preset !== "all") {
    const day = ubToday();
    const month = REPORT_DATE_PRESETS.find((p) => p.id === "month")!.range(
      day,
    )!;
    const qs = new URLSearchParams(month);
    if (presetIsAmbiguous("month", day, REPORT_DATE_PRESETS)) {
      qs.set("preset", "month");
    }
    redirect(`/admin/reports?${qs}`);
  }
  const range: ReportRange = { from, to };

  // Нийт мл ба «хамгийн бага үлдэгдэлтэй 10» хоёуланг SQL өгнө (0062) — өмнө
  // нь бүх каталогийг татаж аваад JS дотор нийлбэр, эрэмбэ хийдэг байв.
  //
  // Үлдэгдэл нь ХУГАЦААНААС ХАМААРАХГҮЙ: «энэ сарын үлдэгдэл» гэж байхгүй,
  // үлдэгдэл нь үргэлж ОДООГИЙНХ. Тиймээс `getStockOverview` муж авахгүй —
  // харин хуудас дээр тэр хоёр блок нь хугацааны шүүлтэд захирагддаггүйг
  // бичиж хэлнэ.
  // «Нэмэлт бараа» хэсэг тугаар (§14) — хаалттай үед prod дээр харагдахгүй.
  const [extrasOn, vialsOn, packagingOn, financeOn] = await Promise.all([
    isFeatureEnabled("extras_shop"),
    isFeatureEnabled("vial_inventory"),
    isFeatureEnabled("packaging_options"),
    isFeatureEnabled("finance_report"),
  ]);
  const [report, stock] = await Promise.all([
    getReportData(range, { extras: extrasOn, vials: vialsOn }),
    getStockOverview({ limit: REPORT_STOCK_LIMIT, activeOnly: true }),
  ]);
  const totalMl = stock.totalAvailableMl;
  const { finance } = report;
  const today = ubToday();
  // `admin_report_series` шинэ нь түрүүлж өгдөг; цагийн тэнхлэг эсрэгээр.
  // Өдрөөр бол борлуулалтгүй өдрийг 0-ээр нөхнө — эс бөгөөс шугам хоосон
  // өдрүүдийг алгасаж, зарагдаагүй 7 хоногийг жигд муруйгаар нууна.
  const seriesRows = [...report.series].reverse();
  const seriesFilled =
    report.bucket === "day"
      ? fillDaySeries(seriesRows, from, to, today, (bucket) => ({
          bucket,
          revenue: 0,
          orders: 0,
          ml: 0,
        }))
      : seriesRows;
  const seriesAsc = seriesFilled.map((d) => ({
    label: bucketLabel(d.bucket),
    revenue: d.revenue,
    orders: d.orders,
    ml: d.ml,
  }));
  const bucketHead = report.bucket === "day" ? "Өдөр" : "Сар";
  const lowestStock = stock.items.map((p) => ({
    name: `${p.brand} — ${p.name}`,
    searchQuery: `${p.brand} ${p.name}`,
    availableMl: p.availableMl,
    lowStockMl: p.lowStockMl,
  }));
  const summary = rangeSummary(from, to);
  // Экспорт, хэвлэх хоёр нь харж буй мужаа дагах ёстой — эс бөгөөс дэлгэц
  // дээрх тоо ба татсан файл хоёр зөрнө.
  const rangeQs = new URLSearchParams();
  if (from) rangeQs.set("from", from);
  if (to) rangeQs.set("to", to);
  const qs = rangeQs.toString();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Тайлан"
        description={summary}
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              {/* Opens the print view; the browser's Save-as-PDF is the export
                  (todo.md B8) — same mechanism as the order invoice. */}
              <Link
                href={
                  qs ? `/admin/reports/print?${qs}` : "/admin/reports/print"
                }
                target="_blank"
              >
                <FileText className="size-4" /> PDF / Хэвлэх
              </Link>
            </Button>
            <ExportButton type="sales" label="Борлуулалт" qs={qs} />
            <ExportButton type="products" label="Бараа" qs={qs} />
            <ExportButton type="inventory" label="Үлдэгдэл" qs={qs} />
          </>
        }
      />

      <div className="bg-card rounded-lg p-3">
        <DateRangeFilter
          from={from}
          to={to}
          params={{}}
          basePath="/admin/reports"
          presetSet="reports"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          value={formatPrice(finance.netSales)}
          label="Цэвэр борлуулалт (хүргэлт, купон, оноо, буцаалт хассан)"
        />
        <Stat
          value={formatPrice(finance.profit)}
          label="Ашиг"
          negative={finance.profit < 0}
        />
        <Stat value={String(finance.saleOrders)} label="Төлсөн захиалга" />
        {/* Үлдэгдэл нь ОДООГИЙНХ — доорх тэмдэглэгээ нь хугацааны шүүлт
            үүнд хамаарахгүйг хэлнэ. */}
        <Stat
          value={`${formatNumber(totalMl)}ml`}
          label="Нийт үлдэгдэл (одоо)"
        />
      </div>

      <Card>
        <CardContent className="p-5">
          <h2 className="mb-4 font-medium">Борлуулалт ба ашгийн задаргаа</h2>
          <FinanceBreakdown
            finance={finance}
            caption={`Борлуулалт ба ашгийн задаргаа — ${summary}`}
          />
        </CardContent>
      </Card>

      {extrasOn && (
        <Card>
          <CardContent className="p-5">
            <h2 className="mb-4 font-medium">Нэмэлт бараа</h2>
            <ReportExtras
              categories={report.extras}
              summary={summary}
              packagingHref={
                packagingOn && financeOn ? "/admin/finance" : undefined
              }
            />
          </CardContent>
        </Card>
      )}

      {extrasOn && report.vials.length > 0 && (
        <Card>
          <CardContent className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-medium">Сав</h2>
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/bottles">
                  Савны нөөц <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
            <ReportVials
              vials={report.vials}
              rangeDays={elapsedRangeDays(from, to, today)}
              summary={summary}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-5">
          <h2 className="mb-4 font-medium">
            {report.bucket === "day"
              ? "Өдөр бүрийн борлуулалт"
              : "Сар бүрийн борлуулалт"}
          </h2>
          {report.series.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Энэ хугацаанд төлөгдсөн захиалга алга.
            </p>
          ) : (
            <>
              <SalesSeriesChart
                data={seriesAsc}
                caption={`Борлуулалт — ${summary}`}
                bucketLabel={bucketHead}
              />
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-105 text-sm">
                  <caption className="sr-only">
                    Борлуулалт {bucketHead.toLowerCase()} тус бүрээр — {summary}
                  </caption>
                  <thead className="text-muted-foreground text-left text-xs">
                    <tr>
                      <th scope="col" className="pb-2 font-medium">
                        {bucketHead}
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        Захиалга
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        Зарсан мл
                      </th>
                      <th scope="col" className="pb-2 text-right font-medium">
                        Цэвэр борлуулалт
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.series.map((m) => (
                      <tr key={m.bucket} className="even:bg-muted/40">
                        <th scope="row" className="py-2 text-left font-medium">
                          {m.bucket}
                        </th>
                        <td className="py-2">{m.orders}</td>
                        <td className="py-2">{m.ml}ml</td>
                        <td className="py-2 text-right font-medium">
                          {formatPrice(m.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* «Захиалгын төлөв»-ийн бялууг хассан: хар theme-д бүх зүсэм саарал/
          цагаан тул аль нь аль төлөв болохыг ялгах боломжгүй байв, тоо нь
          захиалгын жагсаалтын төлвийн chip-ээс аль хэдийн харагдана. */}
      <Card>
        <CardContent className="p-5">
          <h2 className="mb-4 font-medium">
            Хамгийн бага үлдэгдэлтэй{" "}
            <span className="text-muted-foreground text-xs font-normal">
              (одоогийн байдлаар)
            </span>
          </h2>
          <StockBarChart data={lowestStock} />
        </CardContent>
      </Card>

      {/* `grid-cols-1` (= minmax(0,1fr)) заавал: багана заагаагүй бол мөр нь
          агуулгынхаа (урт нэр, график) өргөнөөр сунаж утсан дээр хуудсыг
          дэлгэцээс гаргана — самбарын «Үлдэгдэл багассан»-тай ижил алдаа. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <h2 className="mb-4 font-medium">
              Эрэлттэй бараа{" "}
              <span className="text-muted-foreground text-xs font-normal">
                (барааны дүн, купоноос өмнө)
              </span>
            </h2>
            {report.topProducts.length === 0 ? (
              <p className="text-muted-foreground text-sm">Өгөгдөл алга.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {report.topProducts.map((p) => (
                  <li
                    key={`${p.brand}-${p.name}`}
                    className="flex justify-between gap-3"
                  >
                    <span className="min-w-0">
                      {p.brand} — {p.name}{" "}
                      <span className="text-muted-foreground">×{p.qty}</span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatPrice(p.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <h2 className="mb-4 font-medium">
              Эрэлттэй брэнд{" "}
              <span className="text-muted-foreground text-xs font-normal">
                (барааны дүн, купоноос өмнө)
              </span>
            </h2>
            {report.topBrands.length === 0 ? (
              <p className="text-muted-foreground text-sm">Өгөгдөл алга.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {report.topBrands.map((b) => (
                  <li key={b.brand} className="flex justify-between gap-3">
                    <span className="min-w-0">{b.brand}</span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatPrice(b.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({
  value,
  label,
  negative = false,
}: {
  value: string;
  label: string;
  negative?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <p
          className={`font-serif text-2xl font-semibold ${
            negative ? "text-destructive" : ""
          }`}
        >
          {value}
        </p>
        <p className="text-muted-foreground text-sm">{label}</p>
      </CardContent>
    </Card>
  );
}

function ExportButton({
  type,
  label,
  qs,
}: {
  type: string;
  label: string;
  qs: string;
}) {
  return (
    <Button asChild variant="secondary" size="sm">
      <a href={`/api/admin/reports/export?type=${type}${qs ? `&${qs}` : ""}`}>
        <Download className="size-4" /> {label} CSV
      </a>
    </Button>
  );
}
