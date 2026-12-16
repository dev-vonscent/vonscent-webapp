import { formatPrice } from "@/lib/format";
import type { PackagingReport } from "../api";

/**
 * Бэлгийн боолт (0226): боолт бүрийн тоо, орлого, өртөг, ашиг. Захиалгын
 * snapshot-оос тул дараа нь үнэ, өртөг өөрчлөгдсөн ч энэ сарын тоо
 * өөрчлөгдөхгүй.
 */
export function PackagingReportTable({ report }: { report: PackagingReport }) {
  if (report.options.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Энэ сард бэлгийн боолттой захиалга алга.
      </p>
    );
  }
  const total = report.options.reduce(
    (s, o) => ({
      orders: s.orders + o.orders,
      revenue: s.revenue + o.revenue,
      cost: s.cost + o.cost,
    }),
    { orders: 0, revenue: 0, cost: 0 },
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">Бэлгийн боолт</caption>
        <thead>
          <tr className="text-muted-foreground text-xs">
            <th className="py-2 text-left font-medium">Боолт</th>
            <th className="py-2 text-right font-medium">Тоо</th>
            <th className="py-2 text-right font-medium">Орлого</th>
            <th className="py-2 text-right font-medium">Өртөг</th>
            <th className="py-2 text-right font-medium">Ашиг</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {report.options.map((o) => (
            <tr
              key={`${o.optionId ?? o.name}:${o.price}`}
              className="border-border/60 border-t"
            >
              <td className="py-2 pr-3">
                {o.name}
                <span className="text-muted-foreground text-xs">
                  {" "}
                  · {formatPrice(o.price)}
                  {o.isSeasonal && " · баярын"}
                </span>
              </td>
              <td className="py-2 text-right">{o.orders}</td>
              <td className="py-2 text-right">{formatPrice(o.revenue)}</td>
              <td className="py-2 text-right">{formatPrice(o.cost)}</td>
              <td className="py-2 text-right">
                {formatPrice(o.revenue - o.cost)}
              </td>
            </tr>
          ))}
          <tr className="border-border border-t font-medium">
            <td className="py-2">Нийт</td>
            <td className="py-2 text-right">{total.orders}</td>
            <td className="py-2 text-right">{formatPrice(total.revenue)}</td>
            <td className="py-2 text-right">{formatPrice(total.cost)}</td>
            <td className="py-2 text-right">
              {formatPrice(total.revenue - total.cost)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
