import { PACKAGING_MATERIAL_KIND_LABEL } from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import type { PackagingReport } from "../api";

/**
 * Бэлгийн боолт (0227): сонголт бүрийн тоо, орлого, материалын өртөг, ашиг
 * ба материалын төрлөөр өртөг — үндсэн хайрцаг, нэмэлт материал, баярын
 * гадуур боолт тусдаа. Захиалгын snapshot-оос тул дараа нь үнэ, өртөг
 * өөрчлөгдсөн ч энэ сарын тоо өөрчлөгдөхгүй.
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
    <div className="space-y-4">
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
              <tr key={o.name} className="border-border/60 border-t">
                <td className="py-2 pr-3">
                  {o.name}
                  {o.isSeasonal && (
                    <span className="text-muted-foreground text-xs">
                      {" "}
                      · баярын
                    </span>
                  )}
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
      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        {report.kinds.map((k) => (
          <div key={k.kind} className="bg-muted/40 rounded-md px-3 py-2">
            <dt className="text-muted-foreground text-xs">
              {PACKAGING_MATERIAL_KIND_LABEL[k.kind]}
            </dt>
            <dd className="tabular-nums">
              {k.qty} ширхэг · {formatPrice(k.cost)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
