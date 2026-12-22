import Link from "next/link";
import { BackLink } from "@/features/admin/components/back-link";
import { notFound } from "next/navigation";
import { ArrowLeft, Gift, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { getOrderDetail } from "@/features/admin/api";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { OrderLabelPanel } from "@/features/admin/components/order-label-panel";
import { OrderFinancePanel } from "@/features/finance/components/order-finance-panel";
import {
  buildOrderLines,
  bundleTitle,
  lineBase,
} from "@/lib/orders/order-lines";
import { formatPrice, formatDateTime } from "@/lib/format";
import {
  orderSummaryRows,
  summarySource,
  type OrderSummaryRow,
} from "@/lib/orders/summary";
import { deliveryDayOf, formatDeliveryDay } from "@/lib/time";
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
  PAYMENT_STATUS_LABEL,
} from "@/lib/constants";
import { OrderStatusControl } from "@/features/admin/components/order-status-control";
import { ExtraRestockPanel } from "@/features/admin/components/extra-restock-panel";
import { getOrderPackaging } from "@/features/packaging/admin-api";
import {
  OrderAdminNote,
  OrderPreparedButton,
} from "@/features/admin/components/order-detail-actions";
import { CopyRow } from "@/features/payment/components/copy-row";
import { OrderContactCard } from "@/features/admin/components/order-contact-card";
import {
  deliveredRefund as deliveredRefundAmount,
  refundBreakdown,
} from "@/lib/refund";
import { cn } from "@/lib/utils";
import type { OrderItemRow, VialRow } from "@/db/types";
import { orderLineTitle, vialLabel } from "@/lib/order-lines";

/** «2026.12.13 · 16:43» — секундгүй, огноо цаг хоёрыг ялгаж уншина. */
function orderedAt(value: string): string {
  const [date, time = ""] = formatDateTime(value).split(" ");
  return `${date} · ${time.slice(0, 5)}`;
}

export default async function AdminOrderDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [detail, staff, labelPrint, financeOn, packaging] = await Promise.all([
    getOrderDetail(id),
    getStaffUser(),
    isFeatureEnabled("label_print"),
    isFeatureEnabled("finance_report"),
    // Бэлгийн боолтын snapshot (0226) — тугаас үл хамааран (түүх).
    getOrderPackaging(id),
  ]);
  if (!detail) notFound();
  const {
    order,
    items,
    history,
    customer,
    payments,
    refundAccount,
    vials,
    omittedGiftNames,
    baseCollectionIds,
    adminNote,
  } = detail;
  // Нийт хэдэн бараа — бэлгийн мөр дугаар авахгүй (клиент, 2026-10).
  let lineNo = 0;
  // Цуцлагдсан, төлсөн (хараахан буцаагаагүй) захиалга — админ мөнгө
  // шилжүүлэх ёстой. Дүн нь нийт дүнгээс 1% шимтгэл хассан (src/lib/refund.ts).
  const awaitingRefund =
    order.status === "cancelled" && order.payment_status === "paid";
  // Хүргэгдсэний дараах буцаалт (0114): шимтгэлгүй, хүргэлтийн төлбөргүй —
  // барааны төлсөн дүнг л буцаана, V point ба купон автоматаар буцна.
  const deliveredRefund =
    order.status === "delivered" &&
    order.payment_status === "paid" &&
    staff?.role === "super_admin";
  // Хүргэгдсэн энгийн нэмэлт бараа — мөр бүрээр нөөцөд буцаана (§7.4).
  const restockLines =
    order.status === "delivered" &&
    order.payment_status !== "unpaid" &&
    staff?.role === "super_admin"
      ? items
          .filter(
            (i) =>
              i.line_kind === "extra" &&
              i.extra_inventory_mode === "local_quantity" &&
              i.extra_state === "committed",
          )
          .map((i) => ({
            id: i.id,
            title: orderLineTitle(i),
            qty: i.qty,
            restocked: i.restocked_qty,
          }))
      : [];
  const refund = deliveredRefund
    ? deliveredRefundAmount(order.total, order.shipping_fee)
    : { ...refundBreakdown(order.total), shipping: 0 };

  return (
    // pb-20: баруун доод буланд тогтмол «Тэмдэглэл» товч сүүлчийн мөрийг
    // таглахгүй.
    <div className="space-y-6 pb-20">
      <BackLink
        href="/admin/orders"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Захиалгууд
      </BackLink>

      <div className="space-y-3">
        {/* Дугаар, захиалгын төлөв, төлбөрийн төлөв нэг мөрөнд: «төлсөн үү»
            гэдэг нь хамгийн түрүүнд асуух зүйл бөгөөд өмнө нь зөвхөн «Дүн»
            хэсгийн доод буланд жижиг badge байв. Утсан дээр багтахгүй бол
            badge-үүд дараагийн мөрөнд шилжинэ. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-serif text-2xl font-semibold md:text-3xl">
            {order.order_no}
          </h1>
          <Badge
            className={cn(
              "shrink-0 gap-1.5 px-3 py-1 text-sm",
              ORDER_STATUS_STYLE[order.status],
            )}
          >
            <span className="size-1.5 rounded-full bg-current" />
            {ORDER_STATUS_LABEL[order.status]}
          </Badge>
          <Badge
            variant={order.payment_status === "paid" ? "new" : "secondary"}
            className="shrink-0 px-3 py-1 text-sm"
          >
            {PAYMENT_STATUS_LABEL[order.payment_status]}
          </Badge>
          {/* Слайд 15: буцаалтын хүсэлтийн түр тэмдэглэгээ — «Санхүү» хэсэг
              доод талд тул толгойд ч харагдана. */}
          {financeOn &&
            order.return_requested_at &&
            order.payment_status === "paid" && (
              <Badge variant="sale" className="shrink-0 px-3 py-1 text-sm">
                Буцаалтын хүсэлт
              </Badge>
            )}
        </div>
        {/* Хоёр огноо шошготой, зэрэгцээ — нэг урт мөрөнд « · »-ээр
            нийлж мобайлд тасарч байсныг засав. */}
        <dl className="bg-card grid grid-cols-2 gap-4 rounded-2xl px-4 py-3 text-sm md:inline-grid md:gap-12 md:px-5">
          <div className="space-y-0.5">
            <dt className="text-muted-foreground text-xs">Захиалсан</dt>
            <dd className="tabular-nums">{orderedAt(order.created_at)}</dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-muted-foreground text-xs">Хүргэх өдөр</dt>
            <dd className="font-semibold">
              {formatDeliveryDay(deliveryDayOf(order))}
            </dd>
          </div>
        </dl>
      </div>

      {/* Цуцлагдсан ч мөнгө нь буцаагдаагүй: админ гараар шилжүүлэх ёстой.
          Өмнө нь энэ нь зөвхөн баруун талын «Буцаалт» картад (утсан дээр
          хуудасны голд) байсан тул мартагдах боломжтой байв. */}
      {awaitingRefund && (
        <div
          role="status"
          className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl px-4 py-3 text-sm"
        >
          <p className="font-medium">
            Мөнгө буцаах шаардлагатай: {formatPrice(refund.amount)}
          </p>
          <a href="#refund" className="underline underline-offset-4">
            Данс руу очих
          </a>
        </div>
      )}

      {/* Утсан дээр дараалал: бараа → хаяг → үйлдэл → дүн → түүх. Хоёр баганыг
          `contents` болгож, карт бүрийг `order`-оор зөөнө (≥lg дээр хоёр
          багана хэвээр). Өмнө нь «Үйлдэл» хуудасны 2/3-аас доор байв. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[1fr_320px]">
        <div className="max-lg:contents lg:space-y-6">
          <Card className="max-lg:order-1">
            <CardContent className="[&>div:nth-child(even)]:bg-secondary/60 overflow-hidden rounded-[inherit] p-0">
              {/* Дараалал: дан (ml ↑) → нэмэлт → багц (ml ↑) → бэлэг
                  (`buildOrderLines`, хэрэглэгчийн хуудастай ижил). Бэлэн
                  багцын гишүүд эвхмэл — админ бүрэлдэхүүнийг нь мэднэ;
                  угсарсан багцынх захиалга бүрд өөр тул шууд харагдана. */}
              {buildOrderLines(items, new Set(baseCollectionIds)).map((l) =>
                l.kind === "bundle" ? (
                  <div key={l.key} className="space-y-1.5 p-4 text-sm">
                    <div className="flex justify-between gap-3">
                      <span>
                        {!l.gift && <LineNo n={++lineNo} />}
                        {bundleTitle(l)} · {l.ml}ml × {l.qty}
                        {l.gift && (
                          <Badge variant="secondary" className="ml-2">
                            Бэлэг
                          </Badge>
                        )}
                      </span>
                      <span className="font-medium">{formatPrice(l.base)}</span>
                    </div>
                    {l.type === "base" ? (
                      <details className="text-muted-foreground text-xs">
                        <summary className="cursor-pointer">
                          Бүрэлдэхүүн ({l.members.length})
                        </summary>
                        <BundleMembers members={l.members} vials={vials} />
                      </details>
                    ) : (
                      <BundleMembers members={l.members} vials={vials} />
                    )}
                  </div>
                ) : (
                  <div
                    key={l.item.id}
                    className="flex justify-between gap-3 p-4 text-sm"
                  >
                    <span>
                      {!(l.item.is_gift || l.item.is_sample) && (
                        <LineNo n={++lineNo} />
                      )}
                      {l.item.line_kind === "extra" ? (
                        <>
                          {/* Савлагч декант биш, бэлэн бараа гэдгийг шууд
                              харна (0146). */}
                          {orderLineTitle(l.item)} × {l.item.qty}
                          <Badge variant="secondary" className="ml-2">
                            Нэмэлт
                          </Badge>
                        </>
                      ) : (
                        <>
                          {l.item.brand} {orderLineTitle(l.item)}
                          {/* Аль саванд цутгах вэ — савны тоон нөөц (0146). */}
                          {suffix(
                            l.item.vial_id && vials.get(l.item.vial_id)
                              ? vialLabel(vials.get(l.item.vial_id)!)
                              : null,
                          )}{" "}
                          × {l.item.qty}
                        </>
                      )}
                      {l.item.is_sample && (
                        /* Not "Sample": 2ml is an ordinary paid size in this
                           shop. This flag marks the free 1ml gift line. */
                        <Badge variant="secondary" className="ml-2">
                          Бэлэг
                        </Badge>
                      )}
                    </span>
                    <span className="font-medium">
                      {formatPrice(lineBase(l.item))}
                    </span>
                  </div>
                ),
              )}
              {packaging && (
                // Бараа биш — захиалгын боолт: зөвхөн нэр, үнэ (захиалгын үеийн
                // snapshot). Өртөг, нөөцийн төлөв санхүү/боолтын хуудсанд.
                <div className="flex justify-between gap-3 p-4 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <Gift className="size-4 shrink-0" aria-hidden />
                    {packaging.name}
                  </span>
                  <span className="shrink-0 font-medium">
                    {formatPrice(packaging.price)}
                  </span>
                </div>
              )}
              {(order.omitted_gifts ?? []).map((g) => (
                <div
                  key={`omitted-${g.product_id}`}
                  className="text-muted-foreground flex justify-between gap-3 p-4 text-sm"
                >
                  <span>
                    <Badge variant="secondary" className="mr-2">
                      Ороогүй бэлэг
                    </Badge>
                    {omittedGiftNames.get(g.product_id) ?? "Бэлгийн дээж"}
                  </span>
                  <span className="text-right">
                    {g.reason === "vial"
                      ? "1ml сав дууссан"
                      : g.reason === "stock"
                        ? "Үнэртний үлдэгдэл дууссан"
                        : "Захиалгын дүн босгод хүрээгүй"}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="max-lg:order-2">
            <OrderContactCard order={order} customerId={customer?.id ?? null} />
          </div>

          {history.length > 0 && (
            <Card className="max-lg:order-6">
              <CardContent className="p-5">
                <h2 className="mb-3 font-medium">Төлвийн түүх</h2>
                <ol className="space-y-3">
                  {history.map((h, i) => (
                    <li key={h.id} className="flex gap-3 text-sm">
                      {/* `bg-primary` нь хар theme-д #262626 тул цэг харагдахгүй
                          байв. Сүүлийн (одоогийн) төлөв тод, өмнөхүүд бүдэг. */}
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          i === history.length - 1
                            ? "bg-foreground"
                            : "bg-muted-foreground/50",
                        )}
                      />
                      <div>
                        <p className="font-medium">
                          {ORDER_STATUS_LABEL[h.status]}
                        </p>
                        {h.note && (
                          <p className="text-muted-foreground">{h.note}</p>
                        )}
                        <p className="text-muted-foreground text-xs">
                          {formatDateTime(h.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="max-lg:contents lg:space-y-6">
          <Card className="max-lg:order-4">
            <CardContent className="space-y-3 p-5 text-sm">
              <h2 className="font-medium">Дүн</h2>
              {/* Дараалал нь мөнгө хөдөлсний дараалал: барааны дүн → хасагдах
                  нь → нэмэгдэх хүргэлт → төлсөн дүн. Захиалгын тойм,
                  төлбөрийн хуудас, и-мэйл гурав нь энэ дараалалтай нэг мөр. */}
              {orderSummaryRows(summarySource(order)).map((row) => (
                <Row key={row.label} {...row} />
              ))}
              <Separator />
              <div className="flex justify-between gap-3 font-semibold">
                <span>Нийт төлөх дүн</span>
                <span className="tabular-nums">{formatPrice(order.total)}</span>
              </div>

              {/* QPay-ийн гүйлгээ (0089). Буцаалт нь гараар хийгддэг —
                  QPay-ийн refund API зөвхөн картын гүйлгээнд ажилладаг —
                  тул оператор энэ дугаараар мерчант порталаас хайна.
                  Мөн «би төлсөн» гэсэн маргааны цорын ганц нотолгоо. */}
              {payments.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-muted-foreground text-xs">QPay гүйлгээ</p>
                  {payments.map((pmt) => (
                    <div key={pmt.qpay_payment_id} className="text-xs">
                      <p className="font-mono break-all">
                        {pmt.qpay_payment_id}
                      </p>
                      <p className="text-muted-foreground">
                        {formatPrice(pmt.amount)}
                        {pmt.wallet ? ` · ${pmt.wallet}` : ""}
                        {pmt.paid_at ? ` · ${formatDateTime(pmt.paid_at)}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {(awaitingRefund || deliveredRefund) && (
            <Card id="refund" className="scroll-mt-6 max-lg:order-5">
              <CardContent className="space-y-2 p-5 text-sm">
                {/* Хүргэгдсэн захиалга бүрд (энгийн нөхцөлд) нээлттэй байх шаардлагагүй:
                    буцаалт ховор, харин данс/дүн нь хэрэгтэй үед нэг дарахад гарна.
                    Цуцлагдсан захиалгад үргэлж нээлттэй — энэ нь хийх ажил. */}
                <details open={awaitingRefund} className="group space-y-2">
                  <summary
                    className={cn(
                      "cursor-pointer list-none font-medium",
                      awaitingRefund && "pointer-events-none",
                    )}
                  >
                    Буцаалт
                    {deliveredRefund && (
                      <span className="text-muted-foreground ml-2 text-xs font-normal group-open:hidden">
                        данс, дүн харах
                      </span>
                    )}
                  </summary>
                  <CopyRow
                    label="Шилжүүлэх дүн"
                    value={String(refund.amount)}
                    display={formatPrice(refund.amount)}
                    copy
                    mono
                  />
                  {deliveredRefund ? (
                    <p className="text-muted-foreground text-xs">
                      Барааны төлсөн дүн.
                      {refund.shipping > 0 &&
                        ` Хүргэлтийн төлбөр ${formatPrice(refund.shipping)} буцаагдахгүй — хүргэлт хийгдсэн.`}
                      {order.loyalty_used > 0 &&
                        ` V point-оор төлсөн ${formatPrice(order.loyalty_used)} мөнгөөр биш, оноо болж буцна.`}
                      {order.discount > 0 &&
                        " Ашигласан купон нь хэрэглэгчид буцна."}
                    </p>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      {formatPrice(order.total)} − банкны шимтгэл{" "}
                      {formatPrice(refund.fee)} = {formatPrice(refund.amount)}
                    </p>
                  )}
                  {refundAccount ? (
                    <>
                      <Separator />
                      <CopyRow label="Банк" value={refundAccount.bank} />
                      <CopyRow
                        label="Данс"
                        value={refundAccount.account_number}
                        copy
                        mono
                      />
                      <CopyRow
                        label="Эзэмшигч"
                        value={refundAccount.holder_name}
                        copy
                      />
                    </>
                  ) : (
                    // Админ цуцалсан, эсвэл данс хадгалагдахаас өмнөх захиалга.
                    <p className="text-muted-foreground">
                      Хэрэглэгч буцаалтын данс бичээгүй байна —{" "}
                      {order.contact_phone} дугаараар холбогдоно уу.
                    </p>
                  )}
                </details>
              </CardContent>
            </Card>
          )}

          <Card className="max-lg:order-3">
            <CardContent className="space-y-3 p-5">
              <h2 className="font-medium">Үйлдэл</h2>
              <OrderPreparedButton
                orderId={order.id}
                orderNo={order.order_no}
                status={order.status}
                preparedAt={order.prepared_at}
              />
              <OrderStatusControl
                orderId={order.id}
                current={order.status}
                paymentStatus={order.payment_status}
                hasQpayInvoice={Boolean(order.qpay_invoice_id)}
                canRecover={staff?.role === "super_admin"}
              />
              {restockLines.length > 0 && (
                <ExtraRestockPanel orderId={order.id} lines={restockLines} />
              )}
              {/* Нэхэмжлэхийн хуудас (`/invoice`, хэвлэх товчтой) байсан ч
                  энд холбоос байхгүй тул зөвхөн URL гараар бичсэн хүн л олдог
                  байв. */}
              <Button variant="ghost" className="h-11 w-full md:h-10" asChild>
                <Link href={`/admin/orders/${order.id}/invoice`}>
                  <Printer className="size-4" aria-hidden />
                  Нэхэмжлэх хэвлэх
                </Link>
              </Button>
            </CardContent>
          </Card>

          {labelPrint && (
            <Card className="max-lg:order-7">
              <CardContent className="p-5">
                <OrderLabelPanel order={order} />
              </CardContent>
            </Card>
          )}

          {/* 0218: хүргэлтийн зардал, буцаалтын хүсэлт, дахин хүргэлт. */}
          {financeOn &&
            order.order_type === "goods" &&
            order.payment_status !== "unpaid" && (
              <Card className="max-lg:order-8">
                <CardContent className="p-5">
                  <OrderFinancePanel
                    orderId={order.id}
                    deliveryCost={order.delivery_cost ?? null}
                    shippingFee={order.shipping_fee}
                    returnRequestedAt={order.return_requested_at ?? null}
                    redeliveryCount={order.redelivery_count ?? 0}
                    goodsCost={
                      items.some(
                        (i) =>
                          i.line_kind !== "gift_card" && i.cost_amount == null,
                      )
                        ? null
                        : items.reduce((s, i) => s + (i.cost_amount ?? 0), 0)
                    }
                    materialCost={order.material_cost ?? null}
                  />
                </CardContent>
              </Card>
            )}
        </div>
      </div>

      {/* Dialog + дэлгэцэд тогтмол trigger (task 13). */}
      <OrderAdminNote
        orderId={order.id}
        initial={adminNote?.note ?? ""}
        updatedAt={adminNote?.updated_at ?? null}
      />
    </div>
  );
}

function Row({ label, value, credit, strong }: OrderSummaryRow) {
  return (
    <div className="flex justify-between gap-3">
      <span className={strong ? "text-foreground" : "text-muted-foreground"}>
        {label}
      </span>
      <span className={cn("tabular-nums", credit && "text-success")}>
        {value}
      </span>
    </div>
  );
}

/** Багцын гишүүд — «Creed Aventus · 5ml · Хар сав × 1». */
function BundleMembers({
  members,
  vials,
}: {
  members: OrderItemRow[];
  vials: Map<string, Pick<VialRow, "style" | "ml">>;
}) {
  return (
    <ul className="text-muted-foreground mt-1 space-y-0.5 pl-4 text-xs">
      {members.map((m) => {
        const vial = m.vial_id ? vials.get(m.vial_id) : undefined;
        return (
          <li key={m.id}>
            {m.brand} {orderLineTitle(m)}
            {suffix(vial ? vialLabel(vial) : null)} × {m.qty}
          </li>
        );
      })}
    </ul>
  );
}

/** Мөрийн дугаар — «1. Creed Aventus · 5ml × 1». */
/** « · Хар сав» — хоосон бол юу ч нэмэхгүй. */
function suffix(label: string | null): string {
  return label ? ` · ${label}` : "";
}

function LineNo({ n }: { n: number }) {
  return (
    <span className="text-muted-foreground mr-1.5 tabular-nums">{n}.</span>
  );
}
