import { USER_TIERS, type UserTierKey } from "@/lib/constants";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TIER_COLOR, type TierProgress } from "@/features/tiers/lib";
import type { MonthSpend } from "@/features/admin/lib/customer-summary";
import { SpendRhythmChart } from "./spend-rhythm-chart";

/**
 * Түвшний шат: Standard → Ruby таван алхам, бодит зарцуулалтаар дүүрнэ.
 * Алхам бүр ижил өргөнтэй (босго нь 1M → 10M гэж экспоненциал тул шугаман
 * хуваавал эхний гурав нь харагдахгүй). Өнгө нь ЗӨВХӨН одоогийн түвшнийх —
 * хуудасны цорын ганц өнгөт элемент.
 */
export function TierLadder({ progress }: { progress: TierProgress }) {
  const idx = USER_TIERS.findIndex((t) => t.key === progress.tier.key);
  const color = TIER_COLOR[progress.tier.key as UserTierKey];
  const last = USER_TIERS.length - 1;
  return (
    <div className="w-full">
      <div
        role="meter"
        aria-label="Түвшний явц"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={idx + (progress.next ? progress.ratio : 0)}
        aria-valuetext={
          progress.next
            ? `${progress.tier.label}, ${progress.next.label} хүртэл ${formatPrice(progress.remaining)}`
            : `${progress.tier.label}, дээд түвшин`
        }
        className="flex gap-1"
      >
        {USER_TIERS.slice(0, last).map((t, i) => {
          const fill = i < idx ? 1 : i === idx ? progress.ratio : 0;
          return (
            <span
              key={t.key}
              className="bg-hairline-strong h-1.5 flex-1 overflow-hidden rounded-full"
            >
              <span
                className="block h-full rounded-full"
                style={{ width: `${fill * 100}%`, backgroundColor: color }}
              />
            </span>
          );
        })}
      </div>
      <ol
        className="mt-2 grid text-[11px]"
        style={{ gridTemplateColumns: `repeat(${last}, minmax(0, 1fr)) auto` }}
      >
        {USER_TIERS.map((t, i) => (
          <li
            key={t.key}
            className={cn(
              "truncate tabular-nums",
              i === last && "text-right",
              i === idx
                ? "text-foreground font-semibold"
                : "text-muted-foreground",
            )}
          >
            {t.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Сүүлийн 12 сарын худалдан авалтын хэмнэл — тогтмол үйлчлүүлэгч үү, нэг
 * удаа уу гэдгийг тоо уншилгүй харна. График нь recharts (`SpendRhythmChart`).
 */
export function SpendRhythm({ months }: { months: MonthSpend[] }) {
  const active = months.filter((m) => m.orders > 0).length;
  return (
    <figure className="min-w-0">
      <figcaption className="text-muted-foreground mb-3 flex items-baseline justify-between gap-3 text-xs">
        <span>Сүүлийн 12 сар</span>
        {active > 0 && (
          <span className="tabular-nums">{active} сард худалдан авсан</span>
        )}
      </figcaption>
      {active > 0 ? (
        <SpendRhythmChart months={months} />
      ) : (
        <p className="text-muted-foreground bg-secondary/40 flex h-28 items-center justify-center rounded-md text-sm">
          Сүүлийн 12 сард худалдан авалт алга
        </p>
      )}
    </figure>
  );
}

/** Хавтасны гол тоо — `lead` нь хамгийн том (нийт зарцуулсан). */
export function Figure({
  label,
  value,
  hint,
  lead,
}: {
  label: string;
  value: string;
  hint?: string;
  lead?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col", lead && "col-span-2")}>
      <dt className="text-muted-foreground order-2 mt-1 text-xs">{label}</dt>
      <dd
        className={cn(
          "order-1 font-semibold tracking-tight tabular-nums",
          lead ? "text-3xl sm:text-4xl" : "text-2xl",
        )}
      >
        {value}
      </dd>
      {hint && (
        <dd className="text-muted-foreground order-3 text-xs tabular-nums">
          {hint}
        </dd>
      )}
    </div>
  );
}

/**
 * «Төлсөн захиалга» — «35 / 39» + бүх захиалгын бүрэлдэхүүн (төлсөн ·
 * төлөөгүй · цуцалсан) нэг шугамаар. Админ «39-өөс хэд нь бодит худалдаа
 * болсон бэ» гэдгийг тоо нэмж хасалгүй харна.
 */
export function OrdersFigure({
  paid,
  unpaid,
  cancelled,
  total,
}: {
  paid: number;
  unpaid: number;
  cancelled: number;
  total: number;
}) {
  const other = Math.max(total - paid - unpaid - cancelled, 0);
  const parts = [
    { key: "paid", n: paid, label: "төлсөн", bar: "bg-foreground" },
    { key: "unpaid", n: unpaid, label: "төлөөгүй", bar: "bg-warning" },
    {
      key: "cancelled",
      n: cancelled,
      label: "цуцалсан",
      bar: "bg-destructive/70",
    },
    { key: "other", n: other, label: "бусад", bar: "bg-hairline-strong" },
  ].filter((p) => p.n > 0);
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-muted-foreground order-2 mt-1 text-xs">
        Төлсөн захиалга
      </dt>
      <dd className="order-1 text-2xl font-semibold tracking-tight tabular-nums">
        {formatNumber(paid)}
        {total > paid && (
          <span className="text-muted-foreground text-base font-normal">
            {" "}
            / {formatNumber(total)}
          </span>
        )}
      </dd>
      {total > paid && (
        <dd className="order-3 mt-2 space-y-1.5">
          <div
            aria-hidden
            className="flex h-1.5 w-full max-w-36 gap-0.5 overflow-hidden rounded-full"
          >
            {parts.map((p) => (
              <span
                key={p.key}
                className={cn(
                  "h-full first:rounded-l-full last:rounded-r-full",
                  p.bar,
                )}
                style={{ flexGrow: p.n }}
              />
            ))}
          </div>
          <p className="text-muted-foreground text-xs tabular-nums">
            {parts
              .filter((p) => p.key !== "paid")
              .map((p) => `${formatNumber(p.n)} ${p.label}`)
              .join(" · ")}
          </p>
        </dd>
      )}
    </div>
  );
}
