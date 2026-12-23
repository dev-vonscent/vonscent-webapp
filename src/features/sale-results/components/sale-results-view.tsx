import { formatNumber, formatPrice } from "@/lib/format";
import { ubDateKey } from "@/features/admin/lib/date-range";
import { cn } from "@/lib/utils";
import {
  changePct,
  daysLabel,
  resultsSummary,
  type ResultWindow,
  type SaleResults,
} from "../lib";

/** «12/16–12/23» (УБ). `to` exclusive тул сүүлийн өдөр нь `to − 1ms`. */
export function windowLabel(w: ResultWindow): string {
  const day = (ms: number) => {
    const [, m, d] = ubDateKey(new Date(ms)).split("-").map(Number);
    return `${m}/${d}`;
  };
  const a = day(Date.parse(w.from));
  const b = day(Date.parse(w.to) - 1);
  return a === b ? a : `${a}–${b}`;
}

function signed(n: number): string {
  return `${n > 0 ? "+" : ""}${formatNumber(n)}`;
}

/** «шошго ··· тоо» мөр. `strong` — бүлгийн гол хариулт. */
function Stat({
  label,
  value,
  sub,
  strong = false,
}: {
  label: string;
  value: string;
  sub?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground text-sm whitespace-nowrap">
        {label}
      </dt>
      <dd className="text-right">
        <span
          className={cn(
            "block tabular-nums",
            strong ? "text-xl font-semibold" : "text-base font-medium",
          )}
        >
          {value}
        </span>
        {sub && (
          <span className="text-muted-foreground block text-xs tabular-nums">
            {sub}
          </span>
        )}
      </dd>
    </div>
  );
}

function Group({
  title,
  note,
  children,
}: {
  title: string;
  note: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-secondary space-y-3 rounded-md p-4">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-muted-foreground text-xs tabular-nums">{note}</p>
      </div>
      <dl className="space-y-2.5">{children}</dl>
    </section>
  );
}

/**
 * Хямдралын «Үр дүн» (жагсаалтын ⋯ → Үр дүн sheet-ийн бие): дүгнэлт,
 * хямдралгүй бол → бодит → зарцуулсан, захиалга өмнө → үед → өөрчлөлт.
 */
export function SaleResultsView({ results }: { results: SaleResults }) {
  const { sales, orders, windows } = results;
  const pct = changePct(orders.before, orders.during);

  return (
    <div className="space-y-4">
      <p className="text-pretty">{resultsSummary(results)}</p>

      <Group
        title="Хямдралтай зарагдсан бараа"
        note={`${formatNumber(sales.units)} ширхэг · ${formatNumber(sales.orders)} захиалга`}
      >
        <Stat label="Хямдралгүй бол" value={formatPrice(sales.fullPrice)} />
        <Stat label="Бодит дүн" value={formatPrice(sales.actual)} />
        <Stat
          label="Хямдралд зарцуулсан"
          value={formatPrice(sales.discount)}
          strong
        />
      </Group>

      <Group
        title="Захиалгын тоо (бүх дэлгүүр)"
        note={
          <>
            <span className="whitespace-nowrap">
              Өмнөх {daysLabel(windows.days)} {windowLabel(windows.before)}
            </span>
            {" · "}
            <span className="whitespace-nowrap">
              хямдралын үе {windowLabel(windows.during)}
            </span>
          </>
        }
      >
        <Stat label="Өмнө" value={formatNumber(orders.before)} />
        <Stat label="Хямдралын үед" value={formatNumber(orders.during)} />
        <Stat
          label="Өөрчлөлт"
          value={signed(orders.during - orders.before)}
          sub={pct == null ? undefined : `${pct > 0 ? "+" : ""}${pct}%`}
          strong
        />
      </Group>

      <p className="text-muted-foreground text-xs text-pretty">
        Төлөгдсөн захиалгаар, хүргэлт ба боолт ороогүй. Захиалгын өөрчлөлтөд
        улирлын нөлөө (баяр, бэлгийн үе) мөн орно.
      </p>
    </div>
  );
}
