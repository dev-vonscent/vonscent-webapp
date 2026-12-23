import Link from "next/link";
import { BackLink } from "@/features/admin/components/back-link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getCustomerDetail } from "@/features/admin/api";
import { formatPrice, formatDateTime } from "@/lib/format";
import {
  LOYALTY_REASON_LABEL,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
} from "@/lib/constants";
import { CustomerControl } from "@/features/admin/components/customer-control";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { lifetimeSpendOf, tierForSpend } from "@/features/tiers/lib";
import { TierAvatar } from "@/features/tiers/components/tier-avatar";
import { TierBadge } from "@/features/tiers/components/tier-frame";

export default async function AdminCustomerDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getCustomerDetail(id);
  if (!detail) notFound();
  const { profile, orders, ledger } = detail;
  const spent = orders
    .filter((o) => o.payment_status === "paid")
    .reduce((s, o) => s + o.total, 0);
  // Түвшин (feature flag `user_tiers`) — «Миний захиалга»-тай ижил дүрмээр.
  const tier = (await isFeatureEnabled("user_tiers"))
    ? tierForSpend(lifetimeSpendOf(orders))
    : null;

  return (
    <div className="space-y-6">
      <BackLink
        href="/admin/customers"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Хэрэглэгчид
      </BackLink>

      <div className="flex items-center gap-4">
        <TierAvatar
          tier={tier?.key}
          src={profile.avatar_url}
          name={profile.full_name || "?"}
          size={72}
        />
        <div className="min-w-0 space-y-1.5">
          <h1 className="truncate font-serif text-2xl font-semibold">
            {profile.full_name || "Нэргүй"}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {tier && <TierBadge tier={tier.key} />}
            {tier && (
              <span className="text-muted-foreground text-xs">
                {tier.rate}% V point
              </span>
            )}
            {profile.is_blocked && <Badge variant="sale">Хориглосон</Badge>}
          </div>
        </div>
      </div>

      {/* `items-start`: grid-ийн багана өгөгдмөлөөр мөрийн өндрөөр сунадаг тул
          баруун талын «Удирдах» карт зүүн талын урт баганыг дагаж сунаж, доогоо
          хоосон зайтай болдог байв.
          `grid-cols-1` / `minmax(0,1fr)` + `min-w-0`: grid-ийн багана өгөгдмөлөөр
          агуулгаасаа нарийсдаггүй тул утсан дээр захиалгын хүснэгт баганаа
          сунгаж, хуудсыг бүхэлд нь хажуу тийш гүйлгэдэг байв — одоо хүснэгт
          өөрийн `overflow-x-auto` дотроо гүйлгэгдэнэ. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardContent className="grid grid-cols-3 gap-4 p-5 text-center">
              <Stat label="Захиалга" value={String(orders.length)} />
              <Stat label="Нийт зарцуулсан" value={formatPrice(spent)} />
              <Stat label="V point" value={String(profile.loyalty_points)} />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-1 p-5 text-sm">
              <h2 className="mb-2 font-medium">Холбоо барих</h2>
              <p className="text-muted-foreground">
                Утас: {profile.phone || "—"}
                {profile.phone_verified ? " (баталгаажсан)" : ""}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <h2 className="mb-3 font-medium">Захиалгын түүх</h2>
              {orders.length === 0 ? (
                <p className="text-muted-foreground text-sm">Захиалга алга.</p>
              ) : (
                // Four columns of bare text in a flex row: a screen reader
                // read «VS-0042» «2026.08.12» «Хүргэгдсэн» «45,000₮» with no
                // field names. It is a table, so it is marked up as one.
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
                        <th scope="col" className="px-2 py-1 font-medium">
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
                          <th scope="row" className="p-2 text-left">
                            <Link
                              href={`/admin/orders/${o.id}`}
                              className="hover:text-gold-strong font-mono font-normal"
                            >
                              {o.order_no}
                            </Link>
                          </th>
                          <td className="text-muted-foreground p-2 tabular-nums">
                            {formatDateTime(o.created_at)}
                          </td>
                          <td className="p-2">
                            <Badge className={ORDER_STATUS_STYLE[o.status]}>
                              {ORDER_STATUS_LABEL[o.status]}
                            </Badge>
                          </td>
                          <td className="p-2 text-right font-medium tabular-nums">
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

          {ledger.length > 0 && (
            <Card>
              <CardContent className="p-5">
                <h2 className="mb-3 font-medium">V point гүйлгээ</h2>
                <ul className="[&>li:nth-child(even)]:bg-secondary/60 text-sm [&>li]:rounded-md [&>li]:px-2">
                  {ledger.map((l) => (
                    <li
                      key={l.id}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <span className="text-muted-foreground min-w-0">
                        <span className="text-foreground">
                          {l.reason === "earn" &&
                          l.order?.order_type === "gift_card"
                            ? "Бэлгийн карт худалдан авсны урамшуулал"
                            : (LOYALTY_REASON_LABEL[l.reason] ?? l.reason)}
                        </span>
                        {l.order && (
                          <>
                            {" · "}
                            <Link
                              href={`/admin/orders/${l.order.id}`}
                              className="hover:text-gold-strong font-mono"
                            >
                              {l.order.order_no}
                            </Link>
                          </>
                        )}
                        {l.reason === "admin_adjust" && (
                          <>
                            {" · "}
                            {l.actor?.full_name || "Ажилтан"}
                          </>
                        )}
                        {l.gift_card && (
                          <span className="font-mono">
                            {" · "}
                            {l.gift_card.code}
                          </span>
                        )}
                        {" · "}
                        <span className="tabular-nums">
                          {formatDateTime(l.created_at)}
                        </span>
                        {!l.released && (
                          <Badge variant="outline" className="ml-2">
                            Түгжээтэй
                          </Badge>
                        )}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums ${
                          l.delta >= 0 ? "text-success" : "text-destructive"
                        }`}
                      >
                        {l.delta >= 0 ? "+" : ""}
                        {l.delta.toLocaleString("en-US")}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <Card>
          <CardContent className="space-y-3 p-5">
            <h2 className="font-medium">Удирдах</h2>
            <CustomerControl
              customerId={profile.id}
              role={profile.role}
              loyaltyPoints={profile.loyalty_points}
              isBlocked={profile.is_blocked}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="font-serif text-xl font-semibold">{value}</p>
      <p className="text-muted-foreground text-xs">{label}</p>
    </div>
  );
}
