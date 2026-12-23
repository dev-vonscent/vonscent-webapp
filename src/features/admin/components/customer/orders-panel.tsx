import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatPrice } from "@/lib/format";
import {
  CUSTOMER_ORDERS_PER_PAGE,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
  PAYMENT_STATUS_LABEL,
} from "@/lib/constants";
import type { OrderRow } from "@/db/types";
import type { CustomerSavedCheckout } from "@/features/admin/customer-activity";
import { Empty, SubHeading, listClass, shortDateTime } from "./shared";

/**
 * Захиалгын түүх: мөр бүрт барааны товч жагсаалт, 20-оор хуудаслана. Утсан
 * дээр «Огноо» дугаарын доор орж дүн тасрахгүй.
 */
export function CustomerOrdersPanel({
  orders,
  parts,
  page,
  pageHref,
  allOrdersHref,
  saved,
  itemsFailed,
}: {
  orders: OrderRow[];
  /** order_id → «Sauvage 5ml ×2» хэсгүүд. */
  parts: Map<string, string[]>;
  page: number;
  pageHref: (page: number) => string;
  /** Захиалгын жагсаалт руу энэ хэрэглэгчээр шүүсэн холбоос. */
  allOrdersHref: string | null;
  saved: CustomerSavedCheckout[];
  /** Барааны мөрийг уншиж чадаагүй — товч жагсаалт хоосон байх шалтгаан. */
  itemsFailed?: boolean;
}) {
  const pages = Math.max(
    1,
    Math.ceil(orders.length / CUSTOMER_ORDERS_PER_PAGE),
  );
  const current = Math.min(Math.max(page, 1), pages);
  const rows = orders.slice(
    (current - 1) * CUSTOMER_ORDERS_PER_PAGE,
    current * CUSTOMER_ORDERS_PER_PAGE,
  );

  return (
    <div>
      {itemsFailed && orders.length > 0 && (
        <p role="alert" className="text-destructive mb-3 text-xs">
          Захиалгын барааны жагсаалтыг ачаалж чадсангүй — дүн, төлөв зөв.
        </p>
      )}
      {orders.length === 0 ? (
        <Empty>Захиалга алга.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm [&_tr>:first-child]:pl-0 [&_tr>:last-child]:pr-0">
            <caption className="sr-only">
              Энэ хэрэглэгчийн захиалгын түүх
            </caption>
            <thead className="text-muted-foreground text-left text-xs">
              <tr>
                <th scope="col" className="px-2 py-1 font-medium">
                  Захиалга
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
                <th scope="col" className="px-2 py-1 text-right font-medium">
                  Дүн
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const items = parts.get(o.id) ?? [];
                return (
                  <tr key={o.id} className="hairline-t">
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
                      {items.length > 0 && (
                        <span
                          className="text-muted-foreground line-clamp-2 block max-w-[28ch] text-xs sm:max-w-[40ch]"
                          title={items.join(" · ")}
                        >
                          {items.slice(0, 3).join(" · ")}
                          {items.length > 3 && ` · +${items.length - 3}`}
                        </span>
                      )}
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
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(pages > 1 || allOrdersHref) && (
        <nav
          aria-label="Захиалгын хуудас"
          className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          {pages > 1 ? (
            <span className="flex items-center gap-3">
              {current > 1 ? (
                <Link
                  href={pageHref(current - 1)}
                  className="hover:text-foreground text-muted-foreground underline-offset-4 hover:underline"
                >
                  ← Өмнөх
                </Link>
              ) : null}
              <span className="text-muted-foreground tabular-nums">
                {current} / {pages}
              </span>
              {current < pages ? (
                <Link
                  href={pageHref(current + 1)}
                  className="hover:text-foreground text-muted-foreground underline-offset-4 hover:underline"
                >
                  Дараах →
                </Link>
              ) : null}
            </span>
          ) : (
            <span />
          )}
          {allOrdersHref && (
            <Link
              href={allOrdersHref}
              className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
            >
              Захиалгын жагсаалтаас харах
            </Link>
          )}
        </nav>
      )}

      {saved.length > 0 && (
        <>
          <SubHeading>Дутуу орхисон сагс ({saved.length})</SubHeading>
          <ul className={listClass}>
            {saved.map((s) => (
              <li
                key={s.id}
                className="flex items-start justify-between gap-3 py-2"
              >
                <span className="min-w-0">
                  {s.parts.slice(0, 3).join(" · ") || "—"}
                  {s.parts.length > 3 && (
                    <span className="text-muted-foreground">
                      {" "}
                      · +{s.parts.length - 3}
                    </span>
                  )}
                </span>
                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                  {shortDateTime(s.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
