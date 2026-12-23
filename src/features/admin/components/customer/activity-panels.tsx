import Link from "next/link";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatNumber, formatPrice } from "@/lib/format";
import { REVIEW_REJECT_REASON_LABEL, type ReviewStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { KIND_LABEL, TIER_LABEL } from "@/features/admin/lib/wheel-prizes";
import { GIFT_STATUS_LABEL, GIFT_STATUS_TONE } from "@/features/gift-cards/lib";
import type {
  CustomerCoupon,
  CustomerGiftCard,
  CustomerRedemption,
  CustomerReview,
  CustomerSpin,
  CustomerWish,
} from "@/features/admin/customer-activity";
import { Empty, SubHeading, listClass, shortDateTime } from "./shared";

const SPIN_TYPE_LABEL = {
  free: "Үнэгүй",
  paid: "Оноогоор",
  order: "Захиалгаар",
} as const;

/** Бодит шагнал (багц, бараа) хүргэгдээгүй, хугацаа нь дуусаагүй. */
export function isPendingPhysical(s: CustomerSpin, now: Date): boolean {
  return (
    (s.kind === "bundle" || s.kind === "product") &&
    !s.fulfilled_at &&
    !(s.expires_at && new Date(s.expires_at) < now && !s.order)
  );
}

export function CustomerSpinsPanel({
  spins,
  now,
}: {
  spins: CustomerSpin[];
  now: Date;
}) {
  if (spins.length === 0) return <Empty>Хүрд эргүүлээгүй.</Empty>;
  const pending = spins.filter((s) => isPendingPhysical(s, now));
  const won = spins.filter((s) => s.kind !== "none");
  const spent = spins.reduce((n, s) => n + s.points_spent, 0);

  return (
    <div>
      <p className="text-muted-foreground mb-3 text-xs">
        {spins.length} эргүүлэлт · {won.length} хожил
        {spent > 0 && ` · ${formatNumber(spent)} оноо зарцуулсан`}
      </p>

      {pending.length > 0 && (
        <>
          <SubHeading>Хүргэгдээгүй бодит шагнал ({pending.length})</SubHeading>
          <ul className="mb-2 space-y-2 text-sm">
            {pending.map((s) => (
              <li
                key={s.id}
                className="bg-primary/10 flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2"
              >
                <span className="min-w-0">
                  <span className="block font-medium">{s.label}</span>
                  <span className="text-muted-foreground block text-xs">
                    {shortDateTime(s.created_at)}
                    {s.order ? (
                      <>
                        {" · "}
                        <Link
                          href={`/admin/orders/${s.order.id}`}
                          className="hover:text-gold-strong font-mono"
                        >
                          {s.order.order_no}
                        </Link>
                        -д хамт явна
                      </>
                    ) : s.expires_at ? (
                      ` · ${formatDate(s.expires_at)} хүртэл авах`
                    ) : null}
                  </span>
                </span>
                <Link
                  href="/admin/lucky-wheel"
                  className="text-xs underline underline-offset-4"
                >
                  Бодит шагнал руу
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Хоосон эргүүлэлт олон зуугаар хуримтлагддаг — зөвхөн хожлыг жагсаана,
          хоосны тоог гарчигт. */}
      <SubHeading>
        Хожил ({won.length})
        {spins.length > won.length && ` · ${spins.length - won.length} хоосон`}
      </SubHeading>
      {won.length === 0 ? (
        <Empty>Хожил алга.</Empty>
      ) : (
        <ul className={listClass}>
          {won.map((s) => (
            <li
              key={s.id}
              className="flex items-start justify-between gap-3 py-2"
            >
              <span className="min-w-0">
                <span className="block">
                  {s.label}
                  {s.tier !== "common" && (
                    <Badge variant="gold" className="ml-2">
                      {TIER_LABEL[s.tier]}
                    </Badge>
                  )}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {KIND_LABEL[s.kind]} · {SPIN_TYPE_LABEL[s.spin_type]}
                  {s.points_spent > 0 && ` −${formatNumber(s.points_spent)}`}
                  {" · "}
                  <span className="tabular-nums">
                    {shortDateTime(s.created_at)}
                  </span>
                </span>
              </span>
              {(s.kind === "bundle" || s.kind === "product") && (
                <Badge
                  variant={s.fulfilled_at ? "new" : "hot"}
                  className="shrink-0"
                >
                  {s.fulfilled_at
                    ? "Хүргэсэн"
                    : isPendingPhysical(s, now)
                      ? "Хүлээгдэж буй"
                      : "Аваагүй"}
                </Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function couponValue(c: { type: "percent" | "fixed"; value: number }) {
  return c.type === "percent" ? `${c.value}%` : formatPrice(c.value);
}

function couponState(
  c: CustomerCoupon,
  now: Date,
): { label: string; tone: "new" | "secondary" | "sale" } {
  if (c.used_up) return { label: "Ашигласан", tone: "secondary" };
  if (!c.is_active) return { label: "Идэвхгүй", tone: "secondary" };
  if (c.ends_at && new Date(c.ends_at) < now)
    return { label: "Хугацаа дууссан", tone: "sale" };
  return { label: "Идэвхтэй", tone: "new" };
}

const COUPON_SOURCE_LABEL: Record<string, string> = {
  manual: "Гараар",
  spin: "Хүрд",
  campaign: "Кампанит ажил",
};

function CouponList({
  coupons,
  now,
}: {
  coupons: CustomerCoupon[];
  now: Date;
}) {
  return (
    <ul className={listClass}>
      {coupons.map((c) => {
        const st = couponState(c, now);
        return (
          <li
            key={c.id}
            className="flex items-start justify-between gap-3 py-2"
          >
            <span className="min-w-0">
              <span className="block">
                <span className="font-mono">{c.code}</span> · {couponValue(c)}
                {c.max_discount ? ` (дээд ${formatPrice(c.max_discount)})` : ""}
              </span>
              <span className="text-muted-foreground block text-xs">
                {COUPON_SOURCE_LABEL[c.source] ?? c.source}
                {c.min_subtotal > 0 &&
                  ` · ${formatPrice(c.min_subtotal)}-өөс дээш`}
                {c.ends_at && ` · ${formatDate(c.ends_at)} хүртэл`}
              </span>
            </span>
            <Badge variant={st.tone} className="shrink-0">
              {st.label}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}

export function CustomerCouponsPanel({
  coupons,
  redemptions,
  now,
}: {
  coupons: CustomerCoupon[];
  redemptions: CustomerRedemption[];
  now: Date;
}) {
  if (coupons.length === 0 && redemptions.length === 0)
    return <Empty>Хувийн купон ч, ашигласан купон ч алга.</Empty>;
  const live = coupons.filter((c) => couponState(c, now).tone === "new");
  const dead = coupons.filter((c) => couponState(c, now).tone !== "new");
  return (
    <div>
      <SubHeading>Хувийн купон ({coupons.length})</SubHeading>
      {coupons.length === 0 ? (
        <Empty>Алга.</Empty>
      ) : (
        <>
          {/* Хүрдний купон хурдан хуримтлагдаж ихэнх нь дуусдаг — хэрэглэж
              болохыг нь дээр, дууссаныг эвхэнэ. */}
          {live.length > 0 ? (
            <CouponList coupons={live} now={now} />
          ) : (
            <Empty>Идэвхтэй купон алга.</Empty>
          )}
          {dead.length > 0 && (
            <details className="group mt-2">
              <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs">
                Дууссан, идэвхгүй ({dead.length})
              </summary>
              <div className="mt-2">
                <CouponList coupons={dead} now={now} />
              </div>
            </details>
          )}
        </>
      )}

      <SubHeading>Ашигласан купон ({redemptions.length})</SubHeading>
      {redemptions.length === 0 ? (
        <Empty>Алга.</Empty>
      ) : (
        <ul className={listClass}>
          {redemptions.map((r) => (
            <li
              key={r.id}
              className="flex items-start justify-between gap-3 py-2"
            >
              <span className="min-w-0">
                <span className="block">
                  <span className="font-mono">{r.coupon?.code ?? "—"}</span>
                  {r.coupon && ` · ${couponValue(r.coupon)}`}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {r.order && (
                    <>
                      <Link
                        href={`/admin/orders/${r.order.id}`}
                        className="hover:text-gold-strong font-mono"
                      >
                        {r.order.order_no}
                      </Link>
                      {" · "}
                    </>
                  )}
                  <span className="tabular-nums">
                    {shortDateTime(r.created_at)}
                  </span>
                </span>
              </span>
              {r.cancelled_at && (
                <Badge variant="secondary" className="shrink-0">
                  Буцаагдсан
                </Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CustomerGiftCardsPanel({
  cards,
}: {
  cards: CustomerGiftCard[];
}) {
  if (cards.length === 0)
    return <Empty>Бэлгийн карт аваагүй, ашиглаагүй.</Empty>;
  const bought = cards.filter((c) => c.bought);
  const redeemed = cards.filter((c) => c.redeemed);
  const list = (rows: CustomerGiftCard[], mode: "bought" | "redeemed") => (
    <ul className={listClass}>
      {rows.map((c) => (
        <li
          key={`${mode}-${c.id}`}
          className="flex items-start justify-between gap-3 py-2"
        >
          <span className="min-w-0">
            <span className="block">
              <Link
                href={`/admin/gift-cards/${c.id}`}
                className="hover:text-gold-strong font-mono"
              >
                {c.code}
              </Link>
              {" · "}
              {formatPrice(c.amount)}
            </span>
            <span className="text-muted-foreground block text-xs">
              {mode === "bought" ? (
                <>
                  {c.recipient_name ? `${c.recipient_name}-д` : "Өөртөө"}
                  {c.order && (
                    <>
                      {" · "}
                      <Link
                        href={`/admin/orders/${c.order.id}`}
                        className="hover:text-gold-strong font-mono"
                      >
                        {c.order.order_no}
                      </Link>
                    </>
                  )}
                  {" · "}
                  <span className="tabular-nums">
                    {shortDateTime(c.created_at)}
                  </span>
                </>
              ) : (
                <>
                  {c.points != null && `+${formatNumber(c.points)} V point · `}
                  <span className="tabular-nums">
                    {c.redeemed_at ? shortDateTime(c.redeemed_at) : "—"}
                  </span>
                </>
              )}
            </span>
          </span>
          <Badge className={cn("shrink-0", GIFT_STATUS_TONE[c.status])}>
            {GIFT_STATUS_LABEL[c.status]}
          </Badge>
        </li>
      ))}
    </ul>
  );
  return (
    <div>
      <SubHeading>Худалдаж авсан ({bought.length})</SubHeading>
      {bought.length ? list(bought, "bought") : <Empty>Алга.</Empty>}
      <SubHeading>Ашигласан ({redeemed.length})</SubHeading>
      {redeemed.length ? list(redeemed, "redeemed") : <Empty>Алга.</Empty>}
    </div>
  );
}

const REVIEW_ADMIN_STATUS: Record<
  ReviewStatus,
  { label: string; tone: "new" | "hot" | "sale" }
> = {
  pending: { label: "Хянагдаж буй", tone: "hot" },
  approved: { label: "Нийтлэгдсэн", tone: "new" },
  rejected: { label: "Цуцалсан", tone: "sale" },
};

export function CustomerReviewsPanel({
  reviews,
}: {
  reviews: CustomerReview[];
}) {
  if (reviews.length === 0) return <Empty>Сэтгэгдэл бичээгүй.</Empty>;
  const points = reviews.reduce((n, r) => n + (r.points ?? 0), 0);
  return (
    <div>
      {points > 0 && (
        <p className="text-muted-foreground mb-3 text-xs">
          Сэтгэгдлээр нийт {formatNumber(points)} V point авсан
        </p>
      )}
      <ul className={listClass}>
        {reviews.map((r) => {
          const st = REVIEW_ADMIN_STATUS[r.status];
          return (
            <li key={r.id} className="space-y-1 py-2">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  {r.target ? (
                    <Link
                      href={`/admin/${r.target.kind === "product" ? "products" : "collections"}/${r.target.id}`}
                      className="hover:text-gold-strong"
                    >
                      {r.target.name}
                    </Link>
                  ) : (
                    "—"
                  )}
                  <span
                    className="text-muted-foreground ml-2 inline-flex items-center gap-0.5 text-xs"
                    aria-label={`${r.rating} од`}
                  >
                    <Star className="size-3 fill-current" aria-hidden />
                    {r.rating}
                  </span>
                </span>
                <Badge variant={st.tone} className="shrink-0">
                  {st.label}
                </Badge>
              </div>
              <p className="text-muted-foreground line-clamp-3 text-xs">
                {r.body}
              </p>
              <p className="text-muted-foreground text-xs">
                <span className="tabular-nums">
                  {shortDateTime(r.created_at)}
                </span>
                {r.points ? ` · +${formatNumber(r.points)} V point` : ""}
                {r.reject_reason &&
                  ` · ${REVIEW_REJECT_REASON_LABEL[r.reject_reason]}`}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs">
        <Link
          href="/admin/reviews"
          className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
        >
          Сэтгэгдлийн хяналт руу
        </Link>
      </p>
    </div>
  );
}

const WISH_KIND_LABEL = {
  product: "Үнэртэн",
  collection: "Багц",
  gift_card: "Бэлгийн карт",
} as const;

export function CustomerWishesPanel({ wishes }: { wishes: CustomerWish[] }) {
  if (wishes.length === 0) return <Empty>Хүслийн жагсаалт хоосон.</Empty>;
  return (
    <ul className={listClass}>
      {wishes.map((w) => (
        <li
          key={`${w.kind}-${w.id}`}
          className="flex items-start justify-between gap-3 py-2"
        >
          <span className="min-w-0">
            {w.kind === "gift_card" ? (
              <span className="block">{w.name}</span>
            ) : (
              <Link
                href={`/admin/${w.kind === "product" ? "products" : "collections"}/${w.id}`}
                className="hover:text-gold-strong block"
              >
                {w.brand ? `${w.brand} · ` : ""}
                {w.name}
              </Link>
            )}
            <span className="text-muted-foreground block text-xs">
              {WISH_KIND_LABEL[w.kind]} ·{" "}
              <span className="tabular-nums">{formatDate(w.created_at)}</span>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
