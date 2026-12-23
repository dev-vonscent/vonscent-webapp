import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { BackLink } from "@/features/admin/components/back-link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { RelativeTime } from "@/components/shared/relative-time";
import { getCustomerDetail } from "@/features/admin/api";
import { getCustomerActivity } from "@/features/admin/customer-activity";
import { getStaffUser } from "@/lib/auth/guard";
import {
  formatDate,
  formatNumber,
  formatPhone,
  formatPrice,
} from "@/lib/format";
import {
  CUSTOMER_LEDGER_LIMIT,
  CUSTOMER_LEDGER_LIMIT_ALL,
  ROLE_LABEL,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { CustomerControl } from "@/features/admin/components/customer-control";
import { CopyValue } from "@/features/admin/components/copy-value";
import { FilterChip } from "@/features/admin/components/filter-chip";
import {
  CUSTOMER_SEGMENT_LABEL,
  LEDGER_KINDS,
  orderItemParts,
  summarizeCustomer,
  tasteProfile,
  type LedgerKind,
  type SummaryItem,
} from "@/features/admin/lib/customer-summary";
import { CustomerOrdersPanel } from "@/features/admin/components/customer/orders-panel";
import { CustomerLedgerPanel } from "@/features/admin/components/customer/ledger-panel";
import {
  CustomerCouponsPanel,
  CustomerGiftCardsPanel,
  CustomerReviewsPanel,
  CustomerSpinsPanel,
  CustomerWishesPanel,
  isPendingPhysical,
} from "@/features/admin/components/customer/activity-panels";
import {
  AddressesCard,
  TasteCard,
} from "@/features/admin/components/customer/side-cards";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { tierProgress } from "@/features/tiers/lib";
import { TierAvatar } from "@/features/tiers/components/tier-avatar";
import { TierBadge } from "@/features/tiers/components/tier-frame";

const TABS = [
  "orders",
  "points",
  "spins",
  "coupons",
  "cards",
  "reviews",
  "wishes",
] as const;
type Tab = (typeof TABS)[number];

const TAB_LABEL: Record<Tab, string> = {
  orders: "Захиалга",
  points: "V point",
  spins: "Хүрд",
  coupons: "Купон",
  cards: "Бэлгийн карт",
  reviews: "Сэтгэгдэл",
  wishes: "Хүсэл",
};

export default async function AdminCustomerDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string;
    /** V point түүхийн шүүлтүүр (`LEDGER_KINDS`). */
    kind?: string;
    /** `all` = V point түүхийг бүтнээр. */
    ledger?: string;
    /** Захиалгын хүснэгтийн хуудас. */
    page?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "")
    ? (sp.tab as Tab)
    : "orders";
  const kind: LedgerKind = (LEDGER_KINDS as readonly string[]).includes(
    sp.kind ?? "",
  )
    ? (sp.kind as LedgerKind)
    : "all";
  const ledgerAll = sp.ledger === "all";
  const ledgerLimit = ledgerAll
    ? CUSTOMER_LEDGER_LIMIT_ALL
    : CUSTOMER_LEDGER_LIMIT;

  const [detail, staff, tiersOn, smsOn, financeOn] = await Promise.all([
    getCustomerDetail(id, ledgerLimit),
    getStaffUser(),
    isFeatureEnabled("user_tiers"),
    isFeatureEnabled("sms_marketing"),
    isFeatureEnabled("finance_report"),
  ]);
  if (!detail) notFound();
  const { profile, orders, ledger, ledgerHasMore, ledgerFailed } = detail;
  const activity = await getCustomerActivity(
    id,
    orders.map((o) => o.id),
  );

  // Админы хуудас динамик (cookie) — ISR биш тул `now` render-ийг тогтворгүй
  // болгохгүй. Сегмент, купон/шагналын хугацааны хилд хэрэглэнэ.
  const now = new Date();
  const summary = summarizeCustomer(orders, now);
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
  const pendingPrizes = activity.spins.filter((s) =>
    isPendingPhysical(s, now),
  ).length;

  const itemsByOrder = new Map<string, SummaryItem[]>();
  for (const i of activity.items) {
    const list = itemsByOrder.get(i.order_id) ?? [];
    list.push(i);
    itemsByOrder.set(i.order_id, list);
  }
  const parts = new Map(
    [...itemsByOrder].map(([orderId, items]) => [
      orderId,
      orderItemParts(items),
    ]),
  );
  const paidIds = new Set(
    orders
      .filter((o) => o.payment_status === "paid" && o.status !== "cancelled")
      .map((o) => o.id),
  );
  const taste = tasteProfile(activity.items, paidIds);

  const base = `/admin/customers/${id}`;
  const tabHref = (t: Tab) => (t === "orders" ? base : `${base}?tab=${t}`);
  const counts: Record<Tab, number | undefined> = {
    orders: orders.length,
    points: undefined,
    spins: activity.spins.length,
    coupons: activity.coupons.length + activity.redemptions.length,
    cards: activity.giftCards.length,
    reviews: activity.reviews.length,
    wishes: activity.wishes.length,
  };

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
              {pendingPrizes > 0 && (
                <Badge variant="hot">Хүргэгдээгүй шагнал {pendingPrizes}</Badge>
              )}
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

      {/* Утсан дээр дараалал: тоо → холбоо барих → удирдах → таб → амт → хаяг.
          Хоёр баганыг `max-lg:contents` болгож картыг `order`-оор зөөнө
          (захиалгын хуудастай ижил). */}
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
              {/* URL-ээр солигдоно — табын холбоосыг хуваалцаж, буцахад
                  хадгалагдана. */}
              <nav
                aria-label="Хэрэглэгчийн мэдээллийн хэсэг"
                className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1"
              >
                {TABS.map((t) => (
                  <FilterChip
                    key={t}
                    label={TAB_LABEL[t]}
                    href={tabHref(t)}
                    active={t === tab}
                    variant="segment"
                    count={counts[t] || undefined}
                  />
                ))}
              </nav>

              {tab === "orders" && (
                <CustomerOrdersPanel
                  orders={orders}
                  parts={parts}
                  page={Number(sp.page) || 1}
                  pageHref={(n) => (n <= 1 ? base : `${base}?page=${n}`)}
                  allOrdersHref={
                    profile.phone
                      ? `/admin/orders?q=${encodeURIComponent(profile.phone)}`
                      : null
                  }
                  saved={activity.savedCheckouts}
                />
              )}
              {tab === "points" && (
                <CustomerLedgerPanel
                  ledger={ledger}
                  failed={ledgerFailed}
                  hasMore={ledgerHasMore}
                  kind={kind}
                  limit={ledgerLimit}
                  kindHref={(k) =>
                    `${base}?tab=points${k === "all" ? "" : `&kind=${k}`}${ledgerAll ? "&ledger=all" : ""}`
                  }
                  moreHref={
                    ledgerAll
                      ? null
                      : `${base}?tab=points${kind === "all" ? "" : `&kind=${kind}`}&ledger=all`
                  }
                />
              )}
              {tab === "spins" && (
                <CustomerSpinsPanel spins={activity.spins} now={now} />
              )}
              {tab === "coupons" && (
                <CustomerCouponsPanel
                  coupons={activity.coupons}
                  redemptions={activity.redemptions}
                  now={now}
                />
              )}
              {tab === "cards" && (
                <CustomerGiftCardsPanel cards={activity.giftCards} />
              )}
              {tab === "reviews" && (
                <CustomerReviewsPanel reviews={activity.reviews} />
              )}
              {tab === "wishes" && (
                <CustomerWishesPanel wishes={activity.wishes} />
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

          <TasteCard taste={taste} className="max-lg:order-5" />
          <AddressesCard
            addresses={activity.addresses}
            className="max-lg:order-6"
          />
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
