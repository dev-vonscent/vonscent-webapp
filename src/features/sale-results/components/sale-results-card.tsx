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
function windowLabel(w: ResultWindow): string {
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

/**
 * Нэг тоо. Утсан дээр «шошго ··· тоо» мөр (шошго хуваагдахгүй), sm-ээс
 * дээш багана. `strong` — хайрцгийн гол хариулт (зарцуулсан / өөрчлөлт).
 */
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
    <div className="flex items-baseline justify-between gap-3 sm:block sm:space-y-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-right sm:text-left">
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
  note: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-secondary space-y-3 rounded-md p-4">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-muted-foreground text-xs tabular-nums">{note}</p>
      </div>
      <dl className="grid gap-y-2.5 sm:grid-cols-3 sm:items-start sm:gap-x-4">
        {children}
      </dl>
    </div>
  );
}

/**
 * Хямдралын «Үр дүн» карт (арга хэмжээ, нэртэй хямдрал): хямдралгүй бол →
 * бодит → зарцуулсан, захиалгын тоо өмнө → үед → өөрчлөлт. Сервер
 * компонент — өгөгдөл `../server`-ээс.
 */
export function SaleResultsCard({
  results,
  className,
}: {
  results: SaleResults;
  className?: string;
}) {
  const { sales, orders, windows } = results;
  const pct = changePct(orders.before, orders.during);

  return (
    <section
      aria-labelledby="sale-results-title"
      className={cn("bg-card space-y-4 rounded-lg p-4 sm:p-5", className)}
    >
      <div className="space-y-1">
        <h2 id="sale-results-title" className="font-semibold">
          Үр дүн
          {windows.ongoing && (
            <span className="text-muted-foreground font-normal">
              {" "}
              · одоогийн байдлаар
            </span>
          )}
        </h2>
        <p className="text-pretty">{resultsSummary(results)}</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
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
          note={`Өмнөх ${daysLabel(windows.days)} ${windowLabel(windows.before)} · хямдралын үе ${windowLabel(windows.during)}`}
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
      </div>

      <p className="text-muted-foreground text-xs text-pretty">
        Төлөгдсөн захиалгаар, хүргэлт ба боолт ороогүй. Захиалгын өөрчлөлтөд
        улирлын нөлөө (баяр, бэлгийн үе) мөн орно.
      </p>
    </section>
  );
}
