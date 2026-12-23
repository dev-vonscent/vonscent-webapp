import { USER_TIERS, type UserTierKey } from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TIER_COLOR, type TierProgress } from "@/features/tiers/lib";
import type { MonthSpend } from "@/features/admin/lib/customer-summary";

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
              i > idx && "opacity-60",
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
 * удаа уу гэдгийг тоо уншилгүй харна. Багана бүр бодит дүн (title-д).
 */
export function SpendRhythm({ months }: { months: MonthSpend[] }) {
  const max = Math.max(...months.map((m) => m.total), 1);
  const active = months.filter((m) => m.orders > 0).length;
  return (
    <figure className="min-w-0">
      <figcaption className="text-muted-foreground mb-3 flex items-baseline justify-between gap-3 text-xs">
        <span>Сүүлийн 12 сар</span>
        <span className="tabular-nums">{active} сард худалдан авсан</span>
      </figcaption>
      <div
        role="img"
        aria-label={
          months
            .filter((m) => m.orders > 0)
            .map((m) => `${m.key}: ${formatPrice(m.total)}`)
            .join(", ") || "Сүүлийн 12 сард худалдан авалт алга"
        }
        className="grid h-20 grid-cols-12 items-end gap-1.5"
      >
        {months.map((m, i) => (
          <span
            key={m.key}
            title={`${m.key.replace("-", ".")} · ${m.orders ? `${m.orders} захиалга · ${formatPrice(m.total)}` : "захиалгагүй"}`}
            className={cn(
              "block rounded-sm",
              m.total > 0
                ? i === months.length - 1
                  ? "bg-foreground"
                  : "bg-foreground/55"
                : "bg-hairline-strong",
            )}
            style={{
              height:
                m.total > 0 ? `${Math.max((m.total / max) * 100, 8)}%` : "2px",
            }}
          />
        ))}
      </div>
      <div
        aria-hidden
        className="text-muted-foreground mt-1.5 grid grid-cols-12 gap-1.5 text-center text-[10px] tabular-nums"
      >
        {months.map((m, i) => (
          <span
            key={m.key}
            className={cn(
              i === months.length - 1 && "text-foreground font-medium",
            )}
          >
            {m.month}
          </span>
        ))}
      </div>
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
