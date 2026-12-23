import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { BackLink } from "@/features/admin/components/back-link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { RelativeTime } from "@/components/shared/relative-time";
import {
  getCustomerDetail,
  type CustomerLedgerRow,
} from "@/features/admin/api";
import { getStaffUser } from "@/lib/auth/guard";
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPhone,
  formatPrice,
} from "@/lib/format";
import {
  CUSTOMER_LEDGER_LIMIT,
  LOYALTY_REASON_LABEL,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
  PAYMENT_STATUS_LABEL,
  ROLE_LABEL,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { CustomerControl } from "@/features/admin/components/customer-control";
import { CopyValue } from "@/features/admin/components/copy-value";
import {
  CUSTOMER_SEGMENT_LABEL,
  groupLedger,
  summarizeCustomer,
} from "@/features/admin/lib/customer-summary";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { tierProgress } from "@/features/tiers/lib";
import { TierAvatar } from "@/features/tiers/components/tier-avatar";
import { TierBadge } from "@/features/tiers/components/tier-frame";

/** «2026.12.02 · 02:02» — секундгүй (захиалгын хуудастай ижил). */
function shortDateTime(value: string): string {
  const [date, time = ""] = formatDateTime(value).split(" ");
  return `${date} · ${time.slice(0, 5)}`;
}

function signed(n: number): string {
  return `${n > 0 ? "+" : ""}${formatNumber(n)}`;
}

export default async function AdminCustomerDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [detail, staff, tiersOn, smsOn, financeOn] = await Promise.all([
    getCustomerDetail(id),
    getStaffUser(),
    isFeatureEnabled("user_tiers"),
    isFeatureEnabled("sms_marketing"),
    isFeatureEnabled("finance_report"),
  ]);
  if (!detail) notFound();
  const { profile, orders, ledger, ledgerHasMore, ledgerFailed } = detail;

  // Админы хуудас динамик (cookie) — ISR биш тул `now` render-ийг тогтворгүй
  // болгохгүй. Зөвхөн сегментийн «идэвхгүй» хилд хэрэглэнэ.
  const summary = summarizeCustomer(orders, new Date());
  // Түвшин (feature flag `user_tiers`) — «Миний захиалга»-тай ижил дүрмээр.
  const progress = tiersOn ? tierProgress(summary.spend) : null;
  const tier = progress?.tier ?? null;

  const name = profile.full_name || "Нэргүй";
  const isStaffProfile =
    profile.role !== "customer" && profile.role !== "guest";
  const email = orders.find((o) => o.contact_email)?.contact_email ?? null;
  const lastShip = orders.find(
    (o) => o.order_type !== "gift_card" && o.ship_detail,
  );
  const refundOrder = orders.find(
    (o) => o.status === "cancelled" && o.payment_status === "paid",
  );
  const ledgerEntries = groupLedger(ledger);

  return (
    <div className="space-y-6">
      <BackLink
        href="/admin/customers"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Хэрэглэгчид
      </BackLink>

      {/* Толгой: хэн бэ (нэр, түвшин, эрх, сегмент) + асуудлын дохио нэг дор —
          оператор утсаар ярьж байхдаа «энэ хүнд ямар нэг асуудал бий юу»
          гэдгийг доош гүйлгэлгүй харна. */}
      <div className="space-y-3">
        <div className="flex items-center gap-4">
          <TierAvatar
            tier={tier?.key}
            src={profile.avatar_url}
            name={name}
            size={72}
          />
          <div className="min-w-0 space-y-1.5">
            <h1
              className="truncate font-serif text-2xl font-semibold"
              title={name}
            >
              {name}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              {tier && <TierBadge tier={tier.key} />}
              {tier && (
                <span className="text-muted-foreground text-xs">
                  {tier.rate}% V point
                </span>
              )}
              {isStaffProfile && (
                <Badge variant="gold">{ROLE_LABEL[profile.role]}</Badge>
              )}
              <Badge variant="secondary">
                {CUSTOMER_SEGMENT_LABEL[summary.segment]}
              </Badge>
              {profile.is_blocked && <Badge variant="sale">Хориглосон</Badge>}
              {summary.unpaid > 0 && (
                <Badge variant="hot">Төлөөгүй захиалга {summary.unpaid}</Badge>
              )}
              {financeOn && summary.returnRequested > 0 && (
                <Badge variant="sale">
                  Буцаалтын хүсэлт {summary.returnRequested}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {summary.awaitingRefund > 0 && refundOrder && (
          <div
            role="status"
            className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl px-4 py-3 text-sm"
          >
            <p className="font-medium">
              Мөнгө буцаах шаардлагатай: {summary.awaitingRefund} захиалга
            </p>
            <Link
              href={`/admin/orders/${refundOrder.id}`}
              className="underline underline-offset-4"
            >
              {refundOrder.order_no} руу очих
            </Link>
          </div>
        )}
      </div>

      {/* Утсан дээр дараалал: тоо → холбоо барих → удирдах → захиалга → V point.
          Хоёр баганыг `max-lg:contents` болгож картыг `order`-оор зөөнө
          (захиалгын хуудастай ижил). Өмнө нь «Удирдах» 30 мөр гүйлгээний
          доор, хуудасны хамгийн төгсгөлд байв. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="max-lg:contents lg:min-w-0 lg:space-y-6">
          <Card className="max-lg:order-1">
            <CardContent className="p-5">
              <dl className="grid grid-cols-3 gap-4 text-center">
                <Stat
                  label="Төлсөн захиалга"
                  value={formatNumber(summary.paid)}
                  hint={
                    summary.total > summary.paid
                      ? `нийт ${summary.total}`
                      : undefined
                  }
                />
                <Stat
                  label="Нийт зарцуулсан"
                  value={formatPrice(summary.spend)}
                  hint={
                    progress?.next
                      ? `${progress.next.label} хүртэл ${formatPrice(progress.remaining)}`
                      : undefined
                  }
                />
                <Stat
                  label="V point"
                  value={formatNumber(profile.loyalty_points)}
                  hint={
                    profile.pending_points > 0
                      ? `+${formatNumber(profile.pending_points)} түгжээтэй`
                      : undefined
                  }
                />
              </dl>
            </CardContent>
          </Card>

          <Card className="max-lg:order-4">
            <CardContent className="p-5">
              <h2 className="mb-3 font-medium">Захиалгын түүх</h2>
              {orders.length === 0 ? (
                <p className="text-muted-foreground text-sm">Захиалга алга.</p>
              ) : (
                // Утсан дээр «Огноо» багана дугаарын доор орж, дүн
                // тасрахгүй — өмнө нь хүснэгт хажуу тийш гүйж «99,53…» гэж
                // дүн хагас харагддаг байв.
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <caption className="sr-only">
                      Энэ хэрэглэгчийн захиалгын түүх
                    </caption>
                    <thead className="text-muted-foreground text-left text-xs">
                      <tr>
                        <th scope="col" className="px-2 py-1 font-medium">
                          Дугаар
                        </th>
                        <th
                          scope="col"
                          className="hidden px-2 py-1 font-medium sm:table-cell"
                        >
                          Огноо
                        </th>
                        <th scope="col" className="px-2 py-1 font-medium">
                          Төлөв
                        </th>
                        <th
                          scope="col"
                          className="px-2 py-1 text-right font-medium"
                        >
                          Дүн
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o.id} className="even:bg-muted/40">
                          <th
                            scope="row"
                            className="p-2 text-left align-top font-normal"
                          >
                            <Link
                              href={`/admin/orders/${o.id}`}
                              className="hover:text-gold-strong font-mono whitespace-nowrap"
                            >
                              {o.order_no}
                            </Link>
                            <span className="text-muted-foreground block text-xs whitespace-nowrap tabular-nums sm:hidden">
                              {shortDateTime(o.created_at)}
                            </span>
                          </th>
                          <td className="text-muted-foreground hidden p-2 align-top whitespace-nowrap tabular-nums sm:table-cell">
                            {shortDateTime(o.created_at)}
                          </td>
                          <td className="p-2 align-top">
                            <div className="flex flex-wrap gap-1">
                              <Badge className={ORDER_STATUS_STYLE[o.status]}>
                                {ORDER_STATUS_LABEL[o.status]}
                              </Badge>
                              {o.payment_status !== "paid" &&
                                !(
                                  o.status === "cancelled" &&
                                  o.payment_status === "unpaid"
                                ) && (
                                  <Badge variant="secondary">
                                    {PAYMENT_STATUS_LABEL[o.payment_status]}
                                  </Badge>
                                )}
                              {o.status === "cancelled" &&
                                o.payment_status === "paid" && (
                                  <Badge variant="sale">Буцаах</Badge>
                                )}
                              {o.order_type === "gift_card" && (
                                <Badge variant="outline">Бэлгийн карт</Badge>
                              )}
                            </div>
                          </td>
                          <td className="p-2 text-right align-top font-medium whitespace-nowrap tabular-nums">
                            {formatPrice(o.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="max-lg:order-5">
            <CardContent className="p-5">
              <h2 className="mb-3 font-medium">V point гүйлгээ</h2>
              {ledgerFailed ? (
                <p role="alert" className="text-destructive text-sm">
                  Гүйлгээний түүхийг ачаалж чадсангүй. Хуудсыг дахин ачаална уу.
                </p>
              ) : ledger.length === 0 ? (
                <p className="text-muted-foreground text-sm">Гүйлгээ алга.</p>
              ) : (
                <>
                  <ul className="[&>li:nth-child(even)]:bg-secondary/60 text-sm [&>li]:rounded-md [&>li]:px-2">
                    {ledgerEntries.map((e) =>
                      e.kind === "row" ? (
                        <LedgerItem key={e.row.id} row={e.row} />
                      ) : (
                        <li key={e.key} className="py-2">
                          <details className="group">
                            <summary className="flex cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden">
                              <span className="min-w-0">
                                <span className="block">
                                  Хүрд эргүүлсэн ×{e.spins}
                                  <span className="text-muted-foreground group-open:hidden">
                                    {" "}
                                    · дэлгэх
                                  </span>
                                </span>
                                <span className="text-muted-foreground block text-xs tabular-nums">
                                  {formatNumber(e.cost)}
                                  {e.wins > 0 &&
                                    ` · ${e.wins} хожил ${signed(e.won)}`}
                                  {" · "}
                                  {shortDateTime(e.from)}
                                  {shortDateTime(e.from).slice(0, 10) ===
                                  shortDateTime(e.to).slice(0, 10)
                                    ? `–${shortDateTime(e.to).slice(-5)}`
                                    : ` – ${shortDateTime(e.to)}`}
                                </span>
                              </span>
                              <Delta value={e.net} />
                            </summary>
                            <ul className="border-border mt-2 space-y-1 border-l pl-3 text-xs">
                              {e.rows.map((r) => (
                                <li
                                  key={r.id}
                                  className="text-muted-foreground flex justify-between gap-3"
                                >
                                  <span className="tabular-nums">
                                    {LOYALTY_REASON_LABEL[r.reason] ?? r.reason}
                                    {" · "}
                                    {shortDateTime(r.created_at)}
                                  </span>
                                  <Delta value={r.delta} />
                                </li>
                              ))}
                            </ul>
                          </details>
                        </li>
                      ),
                    )}
                  </ul>
                  {ledgerHasMore && (
                    <p className="text-muted-foreground mt-3 text-xs">
                      Сүүлийн {CUSTOMER_LEDGER_LIMIT} гүйлгээ харагдаж байна.
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="max-lg:contents lg:space-y-6">
          <Card className="max-lg:order-2">
            <CardContent className="p-5 text-sm">
              <h2 className="mb-2 font-medium">Холбоо барих</h2>
              <dl className="divide-border divide-y">
                <InfoRow label="Утас">
                  {profile.phone ? (
                    <span className="flex items-center gap-3">
                      <a
                        href={`tel:${profile.phone}`}
                        className="hover:text-gold-strong inline-flex items-center gap-1.5 font-medium tabular-nums"
                      >
                        <Phone className="size-3.5" aria-hidden />
                        {formatPhone(profile.phone)}
                      </a>
                      <CopyValue value={profile.phone} label="Утас" />
                    </span>
                  ) : (
                    "—"
                  )}
                </InfoRow>
                {email && (
                  <InfoRow label="И-мэйл">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="truncate" title={email}>
                        {email}
                      </span>
                      <CopyValue value={email} label="И-мэйл" />
                    </span>
                  </InfoRow>
                )}
                {smsOn && (
                  <InfoRow label="Урамшууллын SMS">
                    {profile.sms_marketing_opt_out_at ? (
                      <span className="text-muted-foreground">
                        Татгалзсан ·{" "}
                        {formatDate(profile.sms_marketing_opt_out_at)}
                      </span>
                    ) : (
                      "Авна"
                    )}
                  </InfoRow>
                )}
                {lastShip && (
                  <InfoRow label="Сүүлийн хаяг" stacked>
                    {[
                      lastShip.ship_city,
                      lastShip.ship_district,
                      lastShip.ship_detail,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </InfoRow>
                )}
                <InfoRow label="Бүртгүүлсэн">
                  <span className="tabular-nums">
                    {formatDate(profile.created_at)}
                  </span>
                </InfoRow>
                <InfoRow label="Сүүлд захиалсан">
                  {summary.lastOrderAt ? (
                    <RelativeTime value={summary.lastOrderAt} />
                  ) : (
                    "—"
                  )}
                </InfoRow>
              </dl>
            </CardContent>
          </Card>

          <Card className="max-lg:order-3">
            <CardContent className="space-y-3 p-5">
              <h2 className="font-medium">Удирдах</h2>
              <CustomerControl
                customerId={profile.id}
                role={profile.role}
                loyaltyPoints={profile.loyalty_points}
                isBlocked={profile.is_blocked}
                isSelf={staff?.id === profile.id}
                viewerIsSuperAdmin={staff?.role === "super_admin"}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  // `dd` нь `order-first`-ээр дээр — `dt`-ээс өмнө байх ёстой DOM дарааллыг
  // хадгалж, тоонууд нэг шугамд эхэлнэ.
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">
        {label}
        {hint && <span className="block">{hint}</span>}
      </dt>
      <dd className="order-first font-serif text-xl font-semibold tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function InfoRow({
  label,
  stacked,
  children,
}: {
  label: string;
  /** Урт утга (хаяг) — шошгын доор бүтэн өргөнөөр. */
  stacked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "py-2",
        stacked ? "space-y-0.5" : "flex items-center justify-between gap-3",
      )}
    >
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className={cn("min-w-0", !stacked && "text-right")}>{children}</dd>
    </div>
  );
}

function Delta({ value }: { value: number }) {
  return (
    <span
      className={cn(
        "shrink-0 tabular-nums",
        value >= 0 ? "text-success" : "text-destructive",
      )}
    >
      {signed(value)}
    </span>
  );
}

function LedgerItem({ row: l }: { row: CustomerLedgerRow }) {
  const title =
    l.reason === "earn" && l.order?.order_type === "gift_card"
      ? "Бэлгийн карт худалдан авсны урамшуулал"
      : (LOYALTY_REASON_LABEL[l.reason] ?? l.reason);
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      {/* Гарчиг, мета хоёр мөрөнд — өмнө нь бүгд « · »-ээр нэг мөрөнд
          нийлж утсан дээр санамсаргүй газар тасардаг байв. */}
      <span className="min-w-0">
        <span className="block">
          {title}
          {!l.released && (
            <Badge variant="outline" className="ml-2">
              Түгжээтэй
            </Badge>
          )}
        </span>
        <span className="text-muted-foreground block text-xs">
          {l.order && (
            <>
              <Link
                href={`/admin/orders/${l.order.id}`}
                className="hover:text-gold-strong font-mono"
              >
                {l.order.order_no}
              </Link>
              {" · "}
            </>
          )}
          {l.reason === "admin_adjust" && (
            <>
              {l.actor?.full_name || "Ажилтан"}
              {" · "}
            </>
          )}
          {l.gift_card && (
            <>
              <span className="font-mono">{l.gift_card.code}</span>
              {" · "}
            </>
          )}
          <span className="tabular-nums">{shortDateTime(l.created_at)}</span>
        </span>
      </span>
      <Delta value={l.delta} />
    </li>
  );
}
