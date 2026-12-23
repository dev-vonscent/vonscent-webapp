import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleAlert, Phone } from "lucide-react";
import { BackLink } from "@/features/admin/components/back-link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { RelativeTime } from "@/components/shared/relative-time";
import { getCustomerDetail } from "@/features/admin/api";
import {
  getCustomerActivity,
  type ActivitySection,
} from "@/features/admin/customer-activity";
import { LoadError } from "@/features/admin/components/customer/shared";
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
import {
  Figure,
  SpendRhythm,
  TierLadder,
} from "@/features/admin/components/customer/customer-hero";
import {
  CUSTOMER_SEGMENT_LABEL,
  LEDGER_KINDS,
  monthlySpend,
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
  const activity = await getCustomerActivity(id);
  const failed = new Set(activity.failed);
  const capped = new Set(activity.capped);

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
  const actions = [
    pendingPrizes > 0 && {
      label: `Хүргэгдээгүй шагнал ${pendingPrizes}`,
      href: `${base}?tab=spins`,
    },
    summary.unpaid > 0 && {
      label: `Төлөөгүй захиалга ${summary.unpaid}`,
      href: base,
    },
    financeOn &&
      summary.returnRequested > 0 && {
        label: `Буцаалтын хүсэлт ${summary.returnRequested}`,
        href: base,
      },
  ].filter((a): a is { label: string; href: string } => !!a);
  const tabHref = (t: Tab) => (t === "orders" ? base : `${base}?tab=${t}`);
  // Хязгаарт хүрсэн хэсэг «200+», уншиж чадаагүй хэсэг тоогүй.
  const count = (n: number, section?: ActivitySection) =>
    section && failed.has(section)
      ? undefined
      : n
        ? `${formatNumber(n)}${section && capped.has(section) ? "+" : ""}`
        : undefined;
  const counts: Record<Tab, string | undefined> = {
    orders: count(orders.length),
    points: undefined,
    spins: count(activity.spins.length, "spins"),
    coupons: count(
      activity.coupons.length + activity.redemptions.length,
      "coupons",
    ),
    cards: count(activity.giftCards.length, "cards"),
    reviews: count(activity.reviews.length, "reviews"),
    wishes: count(activity.wishes.length, "wishes"),
  };

  return (
    <div className="space-y-6">
      <BackLink
        href="/admin/customers"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Хэрэглэгчид
      </BackLink>

      {/* Хавтас: хэн бэ → хэр үнэ цэнтэй вэ → хэр тогтмол вэ. Оператор утсаар
          ярьж байхдаа асуудлын дохио, түвшин, гол тоог доош гүйлгэлгүй харна. */}
      <section
        aria-labelledby="customer-name"
        className="bg-card overflow-hidden rounded-2xl"
      >
        <div className="flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
          <div className="flex min-w-0 items-center gap-5">
            <TierAvatar
              tier={tier?.key}
              src={profile.avatar_url}
              name={name}
              size={88}
              priority
            />
            <div className="min-w-0 space-y-2.5">
              <h1
                id="customer-name"
                className="truncate text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
                title={name}
              >
                {name}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5">
                {tier && <TierBadge tier={tier.key} />}
                {isStaffProfile && (
                  <Badge variant="gold">{ROLE_LABEL[profile.role]}</Badge>
                )}
                <Badge variant="secondary">
                  {CUSTOMER_SEGMENT_LABEL[summary.segment]}
                </Badge>
                {profile.is_blocked && <Badge variant="sale">Хориглосон</Badge>}
              </div>
            </div>
          </div>

          {progress && (
            <div className="w-full space-y-3 lg:max-w-sm">
              <p className="flex items-baseline justify-between gap-3 text-sm">
                <span>
                  <span className="font-semibold">{progress.tier.label}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {progress.tier.rate}% V point
                  </span>
                </span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {progress.next
                    ? `${progress.next.label} хүртэл ${formatPrice(progress.remaining)}`
                    : "Дээд түвшин"}
                </span>
              </p>
              <TierLadder progress={progress} />
            </div>
          )}
        </div>

        {/* Арга хэмжээ шаардсан дохио — мэдээллийн chip-ээс (эрх, сегмент)
            тусдаа мөрөнд, дарахад холбогдох таб руу. */}
        {actions.length > 0 && (
          <ul
            aria-label="Анхаарах зүйл"
            className="flex flex-wrap gap-2 px-5 pb-5 sm:px-7"
          >
            {actions.map((a) => (
              <li key={a.label}>
                <Link
                  href={a.href}
                  scroll={false}
                  className="bg-warning-surface text-warning hover:bg-warning/20 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium"
                >
                  <CircleAlert className="size-4" aria-hidden />
                  {a.label}
                </Link>
              </li>
            ))}
          </ul>
        )}

        {summary.awaitingRefund > 0 && refundOrder && (
          <div
            role="status"
            className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm sm:px-7"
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

        <div className="hairline-t grid gap-8 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-12">
          <dl className="grid grid-cols-2 content-start gap-6 sm:grid-cols-5">
            <Figure
              lead
              label="Нийт зарцуулсан"
              value={formatPrice(summary.spend)}
            />
            <Figure
              label="Төлсөн захиалга"
              value={formatNumber(summary.paid)}
              hint={
                summary.total > summary.paid
                  ? `нийт ${summary.total}`
                  : undefined
              }
            />
            <Figure
              label="Дундаж сагс"
              value={
                summary.paid
                  ? formatPrice(Math.round(summary.spend / summary.paid))
                  : "—"
              }
            />
            <Figure
              label="V point"
              value={formatNumber(profile.loyalty_points)}
              hint={
                profile.pending_points > 0
                  ? `+${formatNumber(profile.pending_points)} түгжээтэй`
                  : undefined
              }
            />
          </dl>
          <SpendRhythm months={monthlySpend(orders, now)} />
        </div>
      </section>

      {/* Утсан дээр дараалал: холбоо барих → таб → удирдах → амт → хаяг
          (утсаар ярьж буй оператор засварын хяналтыг гүйлгэлгүй захиалгаа харна).
          Хоёр баганыг `max-lg:contents` болгож картыг `order`-оор зөөнө
          (захиалгын хуудастай ижил). */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="max-lg:contents lg:min-w-0">
          <section
            aria-label="Хэрэглэгчийн үйл ажиллагаа"
            className="bg-card overflow-hidden rounded-2xl max-lg:order-2"
          >
            {/* URL-ээр солигдоно — табын холбоосыг хуваалцаж, буцахад
                хадгалагдана. Сонгогдсон таб серверээр render хийгддэг тул
                transition-гүй. */}
            <nav
              aria-label="Хэрэглэгчийн мэдээллийн хэсэг"
              className="hairline-b flex overflow-x-auto px-2 sm:px-4"
            >
              {TABS.map((t) => {
                const active = t === tab;
                return (
                  <Link
                    key={t}
                    href={tabHref(t)}
                    scroll={false}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex shrink-0 items-center gap-1.5 rounded-md px-3 py-3.5 text-sm whitespace-nowrap focus-visible:-outline-offset-2",
                      active
                        ? "text-foreground after:bg-foreground font-medium after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {TAB_LABEL[t]}
                    {counts[t] ? (
                      <span
                        className={cn(
                          "text-xs tabular-nums",
                          active ? "text-muted-foreground" : "opacity-70",
                        )}
                      >
                        {counts[t]}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>

            <div className="p-5 sm:p-6">
              <h2 className="sr-only">{TAB_LABEL[tab]}</h2>
              {tab === "orders" && (
                <CustomerOrdersPanel
                  orders={orders}
                  parts={parts}
                  page={Number(sp.page) || 1}
                  pageHref={(n) => (n <= 1 ? base : `${base}?page=${n}`)}
                  allOrdersHref={
                    profile.phone && orders.length > 0
                      ? `/admin/orders?q=${encodeURIComponent(profile.phone)}`
                      : null
                  }
                  saved={activity.savedCheckouts}
                  itemsFailed={failed.has("items")}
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
              {tab === "spins" &&
                (failed.has("spins") ? (
                  <LoadError what="Хүрдний түүхийг" />
                ) : (
                  <CustomerSpinsPanel spins={activity.spins} now={now} />
                ))}
              {tab === "coupons" &&
                (failed.has("coupons") ? (
                  <LoadError what="Купоныг" />
                ) : (
                  <CustomerCouponsPanel
                    coupons={activity.coupons}
                    redemptions={activity.redemptions}
                    now={now}
                  />
                ))}
              {tab === "cards" &&
                (failed.has("cards") ? (
                  <LoadError what="Бэлгийн картыг" />
                ) : (
                  <CustomerGiftCardsPanel cards={activity.giftCards} />
                ))}
              {tab === "reviews" &&
                (failed.has("reviews") ? (
                  <LoadError what="Сэтгэгдлийг" />
                ) : (
                  <CustomerReviewsPanel reviews={activity.reviews} />
                ))}
              {tab === "wishes" &&
                (failed.has("wishes") ? (
                  <LoadError what="Хүслийн жагсаалтыг" />
                ) : (
                  <CustomerWishesPanel wishes={activity.wishes} />
                ))}
            </div>
          </section>
        </div>

        <div className="max-lg:contents lg:space-y-6">
          <Card className="max-lg:order-1">
            <CardContent className="p-5 text-sm">
              <h2 className="mb-2 font-medium">Холбоо барих</h2>
              <dl className="hairline-divide">
                <InfoRow label="Утас">
                  {profile.phone ? (
                    // gap-4: хуулах товчны 44px талбар дугаарыг бүрхэхгүй.
                    <span className="flex items-center gap-4">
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

          {!failed.has("items") && (
            <TasteCard taste={taste} className="max-lg:order-4" />
          )}
          <AddressesCard
            addresses={activity.addresses}
            failed={failed.has("addresses")}
            className="max-lg:order-5"
          />
        </div>
      </div>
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
