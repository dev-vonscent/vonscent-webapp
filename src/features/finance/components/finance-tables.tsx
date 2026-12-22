import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  POINT_REASON_LABEL,
  financeReportLines,
  signedPrice,
  type FinanceReport,
  type ProductProfit,
  type UnpricedLine,
} from "@/features/finance/lib/report";

/** Борлуулалт → Боломжит ашиг (слайд 10–14). */
export function FinanceLinesTable({
  report,
  caption,
}: {
  report: FinanceReport;
  caption: string;
}) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {financeReportLines(report).map((line) => (
          <tr
            key={line.label}
            className={cn(line.total && "border-border border-t")}
          >
            <th
              scope="row"
              className={cn(
                "py-1.5 text-left",
                line.total
                  ? "font-medium"
                  : "text-muted-foreground font-normal",
                line.note && "pl-4 text-xs",
              )}
            >
              {line.label}
            </th>
            <td
              className={cn(
                "py-1.5 text-right tabular-nums",
                line.total && "font-semibold",
                line.total && line.amount < 0 && "text-destructive",
                line.note && "text-muted-foreground text-xs",
              )}
            >
              {/* Задаргааны мөр нэмэх/хасахаа тэмдгээр заана (хэрэглэгчийн
                  төлсөн хүргэлт courier-ийнхаас их бол «+»). */}
              {signedPrice(line.amount, !line.total)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface CostRow {
  label: string;
  amount: number;
  detail?: string;
}

function CostGroup({
  title,
  total,
  rows,
}: {
  title: string;
  total: number;
  rows: CostRow[];
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">{title}</h3>
        <span className="font-semibold tabular-nums">{signedPrice(total)}</span>
      </div>
      <ul className="space-y-1 text-sm">
        {rows.map((r) => (
          <li key={r.label} className="flex justify-between gap-3">
            <span className="text-muted-foreground min-w-0">
              {r.label}
              {r.detail && <span className="block text-xs">{r.detail}</span>}
            </span>
            <span className="shrink-0 tabular-nums">
              {signedPrice(r.amount)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Хувьсах ба тогтмол зардал (нягтлан бодох бүртгэлийн утгаар). */
export function CostStructure({ report: r }: { report: FinanceReport }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
      <CostGroup
        title="Хувьсах зардал"
        total={r.variableCost}
        rows={[
          {
            label: "Барааны зардал",
            amount: r.goodsCost,
            detail: "Зарсан ml × 1ml-ийн дундаж өртөг",
          },
          {
            label: "Материалын зардал",
            amount: r.materialCost,
            detail: "Уут, хаяг, лац, сав",
          },
          { label: "Маркетингийн зардал", amount: r.marketing.total },
        ]}
      />
      <CostGroup
        title="Тогтмол зардал"
        total={r.fixedCost}
        rows={[
          {
            label: "Цалин",
            amount: r.salary.total,
            detail: `Орлогын ${r.salary.pct}% ${formatPrice(r.salary.auto)}${
              r.salary.manual ? ` + туслах ${formatPrice(r.salary.manual)}` : ""
            }`,
          },
          { label: "Сурталчилгаа", amount: r.ads },
          {
            label: "Software",
            amount: r.software + r.sms,
            detail: r.sms
              ? `SMS (WeSend) ${formatPrice(r.sms)} орсон`
              : undefined,
          },
          ...(r.other ? [{ label: "Бусад", amount: r.other }] : []),
        ]}
      />
    </div>
  );
}

/** Маркетингийн задаргаа (слайд 9). */
export function MarketingBreakdown({ report: r }: { report: FinanceReport }) {
  const m = r.marketing;
  return (
    <div className="space-y-4 text-sm">
      <ul className="space-y-1">
        <li className="flex justify-between gap-3">
          <span className="text-muted-foreground">
            V point (олгосон − зарцуулсан)
          </span>
          <span className="tabular-nums">
            {signedPrice(m.pointsGranted - m.pointsSpent)}
          </span>
        </li>
        <li className="flex justify-between gap-3">
          <span className="text-muted-foreground">
            Купоны хямдрал (энэ сард ашигласан)
          </span>
          <span className="tabular-nums">{signedPrice(m.coupon)}</span>
        </li>
        <li className="flex justify-between gap-3">
          <span className="text-muted-foreground">
            Шагналын барааны өртөг (гранд шагнал)
          </span>
          <span className="tabular-nums">{signedPrice(m.prizeCost)}</span>
        </li>
        <li className="border-border flex justify-between gap-3 border-t pt-1 font-medium">
          <span>Нийт</span>
          <span className="tabular-nums">{signedPrice(m.total)}</span>
        </li>
      </ul>
      {m.points.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className="w-full text-xs">
            <caption className="text-muted-foreground mb-1 text-left">
              V point-ийн урсгал шалтгаанаар
            </caption>
            <thead className="text-muted-foreground text-left">
              <tr>
                <th scope="col" className="py-1 font-medium">
                  Шалтгаан
                </th>
                <th scope="col" className="py-1 pl-2 text-right font-medium">
                  Олгосон
                </th>
                <th scope="col" className="py-1 pl-2 text-right font-medium">
                  Зарцуулсан
                </th>
              </tr>
            </thead>
            <tbody>
              {m.points.map((p) => (
                <tr key={p.reason} className="even:bg-muted/40">
                  <th scope="row" className="py-1 text-left font-normal">
                    {POINT_REASON_LABEL[p.reason] ?? p.reason}
                  </th>
                  <td className="py-1 pl-2 text-right whitespace-nowrap tabular-nums">
                    {formatPrice(p.granted)}
                  </td>
                  <td className="py-1 pl-2 text-right whitespace-nowrap tabular-nums">
                    {formatPrice(p.spent)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Хүргэлт (слайд 13, 15). */
export function DeliveryStats({ report: r }: { report: FinanceReport }) {
  const d = r.deliveries;
  const avg = d.orders > 0 ? Math.round(r.deliveryCost / d.orders) : 0;
  const rows: [string, string][] = [
    ["Хүргэлтийн тоо", `${d.total}`],
    ["  — захиалга", `${d.orders}`],
    ...(d.returns
      ? ([["  — буцаалтаар авчирсан", `${d.returns}`]] as [string, string][])
      : []),
    ...(d.redeliveries
      ? ([["  — дахин хүргэлт", `${d.redeliveries}`]] as [string, string][])
      : []),
    ["Courier-т төлсөн", signedPrice(r.deliveryCost)],
    ["Нэг хүргэлтийн дундаж", formatPrice(avg)],
    ["Хэрэглэгчийн төлсөн хүргэлт", formatPrice(r.shippingPaid)],
  ];
  return (
    <ul className="space-y-1 text-sm">
      {rows.map(([label, value]) => (
        <li key={label} className="flex justify-between gap-3">
          <span
            className={cn(
              "text-muted-foreground",
              label.startsWith(" ") && "pl-3 text-xs",
            )}
          >
            {label.trim()}
          </span>
          <span className="tabular-nums">{value}</span>
        </li>
      ))}
    </ul>
  );
}

/** Барааны ашиг (слайд 12) — жагсаалтын үнээр, бэлэг/шагналгүй. */
export function ProductProfitTable({
  products,
  caption,
}: {
  products: ProductProfit[];
  caption: string;
}) {
  if (products.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Энэ сард зарагдсан бараа алга.
      </p>
    );
  }
  const pctText = (v: number | null) =>
    v === null ? "—" : v < 0 ? `−${-v}%` : `${v}%`;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-180 text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-muted-foreground text-left text-xs">
          <tr>
            {/* Утсан дээр хүснэгт хажуу тийш гүйнэ — нэр наалттай үлдэнэ. */}
            <th
              scope="col"
              className="bg-card sticky left-0 z-10 pb-2 font-medium md:static"
            >
              Бараа
            </th>
            <th scope="col" className="pb-2 font-medium">
              Зарсан
            </th>
            <th
              scope="col"
              className="pb-2 pl-3 text-right font-medium whitespace-nowrap"
            >
              Худалдаа
            </th>
            <th
              scope="col"
              className="pb-2 pl-3 text-right font-medium whitespace-nowrap"
            >
              Өртөг
            </th>
            <th
              scope="col"
              className="pb-2 pl-3 text-right font-medium whitespace-nowrap"
            >
              Ашиг
            </th>
            <th
              scope="col"
              className="pb-2 pl-3 text-right font-medium whitespace-nowrap"
              title="Ашиг / өртөг"
            >
              Өртгөөс
            </th>
            <th
              scope="col"
              className="pb-2 pl-3 text-right font-medium whitespace-nowrap"
              title="Ашиг / худалдааны дүн"
            >
              Үнээс
            </th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.productId} className="even:bg-muted/40 align-top">
              <th
                scope="row"
                className="bg-card sticky left-0 z-10 py-2 pr-3 text-left font-normal max-md:max-w-36 md:static md:bg-transparent"
              >
                <span className="font-medium">{p.brand}</span> — {p.name}
              </th>
              <td className="text-muted-foreground py-2 pr-3 text-xs whitespace-nowrap">
                {/* Өмнөх сарын захиалгын буцаалт тоог хасах руу оруулна;
                    нөөцөд буцаагаагүй буцаалт зөвхөн өртгөөр үлдэнэ. */}
                {p.sizes.length > 0
                  ? p.sizes
                      .map(
                        (s) => `${s.ml}ml×${s.qty < 0 ? `−${-s.qty}` : s.qty}`,
                      )
                      .join(" · ")
                  : "Буцаалт"}
                <span className="block">
                  {p.sizes.length > 0
                    ? `${p.ml < 0 ? `−${-p.ml}` : p.ml}ml`
                    : "нөөцөд буцаагаагүй"}
                </span>
              </td>
              <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">
                {formatPrice(p.revenue)}
              </td>
              <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">
                {formatPrice(p.cost)}
              </td>
              <td
                className={cn(
                  "py-2 pl-3 text-right font-medium whitespace-nowrap tabular-nums",
                  p.profit < 0 && "text-destructive",
                )}
              >
                {signedPrice(p.profit)}
              </td>
              <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">
                {pctText(p.markupPct)}
              </td>
              <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">
                {pctText(p.marginPct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Өртөггүй зарагдсан бараа (0231) — өртгийг нь «Өртөг, материал»-д
 * оруулаагүй бол барааны зардал 0 болж ашиг хэт өндөр гарна.
 */
export function UnpricedNotice({ items }: { items: UnpricedLine[] }) {
  if (items.length === 0) return null;
  return (
    <div
      role="status"
      className="border-warning/40 bg-warning/10 space-y-2 rounded-2xl border p-4 text-sm"
    >
      <p className="font-medium">
        Өртөггүй зарагдсан бараа ({items.length}) — барааны зардал дутуу, ашиг
        хэт өндөр гарсан байж болно
      </p>
      <ul className="text-muted-foreground space-y-0.5">
        {items.slice(0, 8).map((u) => (
          <li key={u.name} className="flex justify-between gap-3">
            <span className="min-w-0">
              {u.name} × {u.qty}
            </span>
            <span className="shrink-0 tabular-nums">
              {formatPrice(u.revenue)}
            </span>
          </li>
        ))}
      </ul>
      {items.length > 8 && (
        <p className="text-muted-foreground text-xs">
          … бас {items.length - 8}
        </p>
      )}
    </div>
  );
}
