import Link from "next/link";
import { ChevronRight, Disc3, Ticket, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VPointIcon } from "@/components/shared/v-point-icon";
import { formatDate } from "@/lib/format";
import type { OrderRewards } from "../types";

/**
 * «Танд нээгдсэн урамшуулал» — төлбөр баталгаажсан хуудсанд (бараа ба
 * бэлгийн карт). Зөвхөн БОДИТООР олгосныг (`orderRewards`) товчоор: дүрс,
 * дүн, үйлдэл. Юу ч аваагүй бол хэсэг гарахгүй.
 *
 * Хүрдний эрх авсан бол «Азын хүрд эргүүлэх» нь хуудасны ҮНДСЭН товч (бүтэн
 * өргөн, `bg-cta`); V point, купоны үйлдэл мөр дотроо хоёрдогч холбоос
 * (2026-12-21). Купоны код энд байхгүй — «Купон харах»-д.
 */
export function RewardsPanel({ rewards }: { rewards: OrderRewards | null }) {
  if (!rewards) return null;
  const { spins, points, coupon } = rewards;
  const rows: { key: string; node: React.ReactNode }[] = [];
  if (spins > 0) {
    rows.push({
      key: "spins",
      node: (
        <div className="py-3">
          <RewardLine icon={Disc3} value={`Хүрдний ${spins} эрх`} />
          <Button
            asChild
            className="bg-cta text-cta-foreground hover:bg-cta/90 mt-3 h-11 w-full font-semibold"
          >
            <Link href="/lucky-wheel">Азын хүрд эргүүлэх</Link>
          </Button>
        </div>
      ),
    });
  }
  if (points > 0) {
    rows.push({
      key: "points",
      node: (
        <div className="flex items-center gap-2 py-2">
          {/* V point-ийн дансны хуудастай (`v-point-page.tsx`) ижил зоос —
              ерөнхий lucide зоос биш. */}
          <RewardLine
            mark={<VPointIcon className="text-gold size-10" />}
            value={`+${points.toLocaleString("mn-MN")} V point`}
          />
          <InlineAction href="/account/loyalty" label="Дансаа харах" />
        </div>
      ),
    });
  }
  if (coupon) {
    rows.push({
      key: "coupon",
      node: (
        <div className="flex items-center gap-2 py-2">
          <RewardLine
            icon={Ticket}
            value={`${coupon.label}-ийн купон`}
            note={
              coupon.endsAt ? `${formatDate(coupon.endsAt)} хүртэл` : undefined
            }
          />
          <InlineAction href="/account/coupons" label="Купон харах" />
        </div>
      ),
    });
  }
  if (rows.length === 0) return null;

  return (
    <section
      aria-labelledby="rewards-heading"
      className="bg-card mt-3 rounded-2xl px-4 pt-3 pb-1 md:px-5"
    >
      <h2
        id="rewards-heading"
        className="text-muted-foreground text-xs font-medium"
      >
        Танд нээгдсэн урамшуулал
      </h2>
      {/* Мөр хооронд `gold-rule` — сайт border хэрэглэдэггүй (globals.css). */}
      <ul>
        {rows.map((row, i) => (
          <li key={row.key}>
            {i > 0 && <div aria-hidden="true" className="gold-rule" />}
            {row.node}
          </li>
        ))}
      </ul>
    </section>
  );
}

function RewardLine({
  icon: Icon,
  mark,
  value,
  note,
}: {
  icon?: LucideIcon;
  /** Өөрөө дугуй хэлбэртэй 40px тэмдэг (V point зоос) — дэвсгэргүй. */
  mark?: React.ReactNode;
  value: string;
  note?: string;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      {mark ? (
        <span className="flex size-10 shrink-0 items-center justify-center">
          {mark}
        </span>
      ) : Icon ? (
        <span className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="font-semibold tabular-nums">{value}</p>
        {note && (
          <p className="text-muted-foreground text-xs tabular-nums">{note}</p>
        )}
      </div>
    </div>
  );
}

/** Мөр доторх хоёрдогч үйлдэл — 44px өндөр дарах талбайтай. */
function InlineAction({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="hover:bg-accent -mr-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium transition-colors"
    >
      {label}
      <ChevronRight
        className="text-muted-foreground size-4"
        aria-hidden="true"
      />
    </Link>
  );
}
