"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { formatPrice } from "@/lib/format";
import {
  AXIS_TICK,
  ChartTable,
  TOOLTIP_STYLE,
} from "@/features/admin/components/report-charts";
import type { MonthSpend } from "@/features/admin/lib/customer-summary";

/**
 * Сүүлийн 12 сарын худалдан авалт — тайлангийн графиктай ижил recharts,
 * tooltip/өнгө (`report-charts.tsx`). Утсан дээр багана дээр дарахад дүн
 * гарна. Дэлгэц уншигчид ижил тоог нуусан хүснэгтээр.
 */
export function SpendRhythmChart({ months }: { months: MonthSpend[] }) {
  const data = months.map((m) => ({
    label: String(m.month),
    period: m.key.replace("-", "."),
    total: m.total,
    orders: m.orders,
  }));
  return (
    <div className="h-28 w-full">
      <ChartTable
        caption="Сүүлийн 12 сарын худалдан авалт"
        columns={["Сар", "Дүн (₮)", "Захиалга"]}
        rows={data.map((d) => [d.period, d.total, d.orders])}
      />
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: 0, right: 0, top: 4, bottom: 0 }}>
          <XAxis
            dataKey="label"
            tick={{ ...AXIS_TICK, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "var(--muted)" }}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            contentStyle={TOOLTIP_STYLE}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.period ?? ""}
            formatter={(value, _name, item) => [
              `${formatPrice(Number(value ?? 0))} · ${item?.payload?.orders ?? 0} захиалга`,
              "Худалдан авалт",
            ]}
          />
          <Bar
            dataKey="total"
            fill="var(--chart-1)"
            radius={[3, 3, 0, 0]}
            maxBarSize={22}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
