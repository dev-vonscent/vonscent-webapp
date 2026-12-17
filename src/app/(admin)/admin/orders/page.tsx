import * as React from "react";
import Link from "next/link";
import { Search, ShoppingCart, X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { OrdersTable } from "@/features/admin/components/orders-table";
import { DateRangeFilter } from "@/features/admin/components/date-range-filter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ServerPager,
  makeHrefBuilder,
} from "@/features/admin/components/server-pager";
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUSES,
  UNPREPARED_FILTER,
  type OrderStatus,
} from "@/lib/constants";
import { FilterChip } from "@/features/admin/components/filter-chip";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ubIso } from "@/features/admin/lib/date-range";
import { formatDeliveryDay } from "@/lib/time";
import type { OrderRow } from "@/db/types";

/** Server-side page size; the table no longer paginates on the client. */
const ORDERS_PER_PAGE = 50;

/**
 * Chip-ийн мөр: утсан дээр нэг мөрөнд хэвтээ гүйдэг (7 төлвийн chip 3 мөр
 * болж, эхний захиалгыг дэлгэцийн доод ирмэг рүү түлхдэг байв); том дэлгэцэд
 * мөр шилжинэ. `-mx-4 px-4` нь гүйлгэх мөрийг дэлгэцийн ирмэг хүртэл тэлнэ.
 * Scrollbar-ыг нуухгүй: «хажууд бас chip байна» гэдгийг мэдэгдэх цорын ганц
 * сэжүүр (design.md §6.1).
 */
const CHIP_ROW =
  "-mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0";

/** Сегментийн мөр: утсан дээр хэвтээ гүйнэ, `-mx-3 px-3` нь самбарын ирмэг хүртэл. */
const SEGMENT_SCROLLER =
  "-mx-3 overflow-x-auto px-3 pb-1 md:mx-0 md:overflow-visible md:px-0 md:pb-0";
/**
 * Хугацааны chip нэг мөрөнд үргэлж (мөр таслахгүй), багтахгүй бол өөрөө гүйнэ.
 * Өмнө нь chip-үүд мөр таслагдаж «Тодорхой хугацаа» доош унаж, «Цэвэрлэх» нь
 * тусдаа баруун захад үлддэг байв (~1000px өргөнд).
 */
const DATE_SCROLLER = "min-w-0 flex-nowrap overflow-x-auto pb-1 md:pb-0";

/**
 * URL-ийн `sort` → өгөгдлийн сангийн багана. Зөвхөн жагсаалтад бичигдсэн
 * утга л `order()`-д орно (хэрэглэгчийн бичсэн багана нэр шууд орохгүй).
 * `prepared` нь хүснэгтийн «Бэлдсэн» багана, `prepared_at` дээр эрэмбэлнэ.
 * Төлөв, төлбөр, утас, шошго энд байхгүй: эхний хоёр нь англи түлхүүрээр
 * цэгцлэгдэж ажлын дарааллаар биш болно (шүүлтийг chip хийнэ), сүүлийн хоёр нь
 * тооцоолсон утга.
 */
const SORT_COLUMNS = {
  order_no: "order_no",
  created_at: "created_at",
  deliver_on: "deliver_on",
  contact_name: "contact_name",
  total: "total",
  prepared: "prepared_at",
} as const;
type SortId = keyof typeof SORT_COLUMNS;

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    from?: string;
    to?: string;
    page?: string;
    /** Хүргэх өдөр (yyyy-MM-dd, UB) — «Бэлдэх захиалга»-ын өдрийн шүүлт. */
    deliver?: string;
    /** Эрэмбэлэх багана (`SORT_COLUMNS`) ба чиглэл (`asc` | `desc`). */
    sort?: string;
    dir?: string;
  }>;
}) {
  const {
    status,
    q,
    from,
    to,
    page,
    deliver: rawDeliver,
    sort: rawSort,
    dir,
  } = await searchParams;
  const deliver = /^\d{4}-\d{2}-\d{2}$/.test(rawDeliver ?? "")
    ? rawDeliver
    : undefined;
  const pageIndex = Math.max(0, (Number(page) || 1) - 1);
  const supabase = await createClient();
  let orders: OrderRow[] = [];
  // `null` = demo mode (no Supabase); a number is the real total, which the
  // pager needs. The old `.limit(200)` truncated silently, so past 200 orders
  // the list was simply wrong with nothing on screen saying so.
  let total: number | null = null;
  // Shown on the chip so a backlog is visible without opening the filter.
  let unpreparedCount: number | null = null;
  // «Бэлдэх захиалга»-ын хүргэх өдөр бүрийн тоо — хэдэн өдрийн дараа
  // хүргүүлэх захиалга жагсаалтын доор живж мартагдахгүй (клиент, 2026-10).
  let prepDays: { day: string; count: number }[] = [];
  const preparing = status === UNPREPARED_FILTER;
  // Бэлдэх жагсаалт хүргэх өдрөөр: ойрын нь эхэндээ. Бусад үед хамгийн шинэ нь.
  const defaultSort: { id: SortId; desc: boolean } = preparing
    ? { id: "deliver_on", desc: false }
    : { id: "created_at", desc: true };
  const sortId: SortId | undefined =
    rawSort && Object.hasOwn(SORT_COLUMNS, rawSort)
      ? (rawSort as SortId)
      : undefined;
  const sort = sortId ? { id: sortId, desc: dir === "desc" } : defaultSort;
  if (supabase) {
    // Бэлгийн картын захиалга энд орохгүй: төлсөн даруйдаа «хүргэгдсэн» болдог,
    // бэлдэх/хүргэх ажилгүй. Картыг /admin/gift-cards дээр удирдана.
    let query = supabase
      .from("orders")
      .select("*", { count: "exact" })
      .eq("order_type", "goods");
    // `prepared` өсөхөөр = бэлдээгүй (null) нь эхэнд. Бусад багана null-ийг
    // төгсгөлд нь тавина: `deliver_on`-гүй хуучин захиалга хоёр чиглэлд ч
    // доор үлдэнэ (хүснэгт тэдний хүргэх өдрийг `created_at + 1`-ээр харуулдаг).
    query = query.order(SORT_COLUMNS[sort.id], {
      ascending: !sort.desc,
      nullsFirst: sort.id === "prepared" && !sort.desc,
    });
    // Ижил утгатай мөрүүдийн дараалал хуудас хооронд тогтвортой байх ёстой —
    // эс бөгөөс 50-ийн заагт нэг захиалга хоёр хуудсанд гарч, нэг нь алга болно.
    if (sort.id !== "created_at") {
      query = query.order("created_at", { ascending: !sortId && preparing });
    }
    query = query.order("id", { ascending: true });
    query = query.range(
      pageIndex * ORDERS_PER_PAGE,
      pageIndex * ORDERS_PER_PAGE + ORDERS_PER_PAGE - 1,
    );
    // Төлөгдөөгүй цуцлалт (30 минутын хугацаа, «Дараа захиалах», «Устгах»)
    // админд захиалга биш — мөнгө ороогүй, хийх ажил алга (0124, клиент
    // 2026-10). «Цуцлагдсан» нь зөвхөн төлсний дараа цуцалсан захиалга.
    query = query.or("status.neq.cancelled,payment_status.neq.unpaid");
    if (preparing) {
      query = query.eq("status", "confirmed").is("prepared_at", null);
    } else if (status && ORDER_STATUSES.includes(status as OrderStatus)) {
      query = query.eq("status", status);
    }
    if (q) {
      // Order number, customer name or phone — the three things staff have to
      // hand when a delivery problem comes in (requirement_fb.md A1).
      const term = q.replace(/[%,()]/g, "");
      query = query.or(
        `order_no.ilike.%${term}%,contact_name.ilike.%${term}%,contact_phone.ilike.%${term}%`,
      );
    }
    const fromIso = ubIso(from);
    const toIso = ubIso(to);
    if (fromIso) query = query.gte("created_at", fromIso);
    if (toIso) query = query.lte("created_at", toIso);
    if (deliver) query = query.eq("deliver_on", deliver);
    const [{ data, count }, unprepared] = await Promise.all([
      query,
      supabase
        .from("orders")
        .select("deliver_on", { count: "exact" })
        .eq("order_type", "goods")
        .eq("status", "confirmed")
        .is("prepared_at", null)
        .limit(1000),
    ]);
    orders = (data as OrderRow[] | null) ?? [];
    total = count ?? 0;
    unpreparedCount = unprepared.count ?? 0;
    const byDay = new Map<string, number>();
    for (const r of (unprepared.data as
      | { deliver_on: string | null }[]
      | null) ?? []) {
      if (r.deliver_on)
        byDay.set(r.deliver_on, (byDay.get(r.deliver_on) ?? 0) + 1);
    }
    prepDays = [...byDay]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, count]) => ({ day, count }));
  }

  // Paging keeps every filter; changing a filter resets to page 1.
  const hrefWith = makeHrefBuilder("/admin/orders", {
    status,
    q,
    from,
    to,
    deliver,
    sort: sortId,
    dir: sortId ? (dir === "desc" ? "desc" : "asc") : undefined,
  });
  const pageHref = (i: number) =>
    hrefWith({ page: i > 0 ? String(i + 1) : undefined });
  const statusHref = (s?: OrderStatus | typeof UNPREPARED_FILTER) =>
    hrefWith({ status: s, page: undefined, deliver: undefined });
  const deliverHref = (day?: string) =>
    hrefWith({ deliver: day, page: undefined });

  const hasFilter = Boolean(status || q || from || to || deliver);

  return (
    <div className="space-y-6">
      <PageHeader title="Захиалга" count={total ?? undefined} />

      {/* Нэг шүүлтийн самбар, гурван түвшин: төлөв (үндсэн, сегмент) → хайлт ба
          хугацаа (нэг мөрөнд) → шошгоны хэрэгсэл (хүснэгтийн дээр, тусдаа).
          Өмнө нь гурван тусдаа блок, хоёр мөр ижил харагдах chip байсан тул
          «аль нь юуг шүүдэг» нь ялгарахгүй, шүүлт ~270px өндөр эзэлдэг байв. */}
      <section
        aria-label="Захиалгын шүүлт"
        className="bg-card space-y-3 rounded-2xl p-3 md:p-4"
      >
        {/* Төлөв. Chip бүр хайлт, огнооны мужийг дагуулна — завсар нь
            алдах нь чимээгүй өгөгдөл алдалт байв. */}
        <nav aria-label="Төлвөөр шүүх" className={SEGMENT_SCROLLER}>
          <div className="bg-secondary inline-flex w-max items-center gap-0.5 rounded-full p-1">
            <FilterChip
              variant="segment"
              label="Бүгд"
              href={statusHref(undefined)}
              active={!status}
            />
            {ORDER_STATUSES.map((s) => (
              <React.Fragment key={s}>
                <FilterChip
                  variant="segment"
                  label={ORDER_STATUS_LABEL[s]}
                  href={statusHref(s)}
                  active={status === s}
                />
                {/* «Баталгаажсан»-ын дараа: тэр жагсаалт, гэхдээ бэлдэгч
                    аль хэдийн тэмдэглэснийг хассан. Тоо нь хуримтлагдсан
                    ажлыг шүүлтийг нээлгүй харуулна. */}
                {s === "confirmed" && (
                  <FilterChip
                    variant="segment"
                    label="Бэлдэх захиалга"
                    count={unpreparedCount || undefined}
                    href={statusHref(UNPREPARED_FILTER)}
                    active={status === UNPREPARED_FILTER}
                  />
                )}
              </React.Fragment>
            ))}
          </div>
        </nav>

        {/* «Бэлдэх захиалга»: хэдний хүргэлтийнхийг бэлдэх вэ — өдрөөр. */}
        {preparing && prepDays.length > 0 && (
          <div className={CHIP_ROW}>
            <span className="text-muted-foreground shrink-0 text-xs">
              Хүргэх өдөр
            </span>
            <FilterChip
              label="Бүх өдөр"
              href={deliverHref(undefined)}
              active={!deliver}
            />
            {prepDays.map((d) => (
              <FilterChip
                key={d.day}
                label={`${formatDeliveryDay(d.day)} (${d.count})`}
                href={deliverHref(d.day)}
                active={deliver === d.day}
              />
            ))}
          </div>
        )}

        {/* Хүргэх өдрийн шүүлт «Бэлдэх захиалга»-аас гадна URL-д үлдэж болно
            (хуучин холбоос). Тэр үед шүүлт идэвхтэй гэдэг ямар ч chip-ээс
            харагдахгүй, жагсаалт хоосон болбол шалтгаан нь мэдэгдэхгүй байв. */}
        {deliver && !preparing && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Хүргэх өдөр</span>
            <Link
              href={deliverHref(undefined)}
              aria-label={`Хүргэх өдрийн шүүлтийг арилгах: ${formatDeliveryDay(deliver)}`}
              className="bg-cta text-cta-foreground inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-medium md:min-h-8"
            >
              {formatDeliveryDay(deliver)}
              <X className="size-3.5" aria-hidden />
            </Link>
          </div>
        )}

        {/* Хайлт зүүн, хугацаа баруун: «өнөөдрийн захиалга» гэдэг асуулт
            хоёр хяналтын аль нэгээр шийдэгдэнэ (A1: «өдөр цагаар, дугаараар,
            утсаар»). Шошго «Хайлт» нь бичигдэхгүй — талбар өөрөө тайлбарладаг,
            `aria-label` дэлгэц уншигчид хүрнэ. */}
        {/* Хайлт зүүн, хугацаа баруун захад (space-between). Багтахгүй бол хугацааны
            бүлэг нэг эгнээгээрээ доош шилжинэ, мөр таслагдахгүй. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <form
            action="/admin/orders"
            role="search"
            className="flex w-full gap-2 md:w-80 md:shrink-0"
          >
            {status && <input type="hidden" name="status" value={status} />}
            {deliver && <input type="hidden" name="deliver" value={deliver} />}
            {/* Хугацаа, эрэмбэ URL-д байдаг тул хайлт илгээхэд хамт явна. */}
            {from && <input type="hidden" name="from" value={from} />}
            {to && <input type="hidden" name="to" value={to} />}
            {sortId && <input type="hidden" name="sort" value={sortId} />}
            {sortId && (
              <input
                type="hidden"
                name="dir"
                value={dir === "desc" ? "desc" : "asc"}
              />
            )}
            <div className="relative min-w-0 flex-1">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden
              />
              <Input
                type="search"
                name="q"
                defaultValue={q}
                aria-label="Хайлт: дугаар, нэр, утас"
                placeholder="Дугаар / нэр / утас"
                enterKeyHint="search"
                className="h-11 pl-9 md:h-10"
              />
            </div>
            <Button type="submit" variant="secondary" className="h-11 md:h-10">
              Хайх
            </Button>
          </form>

          <div className="flex w-full min-w-0 items-center gap-2 md:w-auto">
            <DateRangeFilter
              tone="soft"
              className={DATE_SCROLLER}
              from={from}
              to={to}
              params={{
                status,
                q,
                deliver,
                sort: sortId,
                dir: sortId ? (dir === "desc" ? "desc" : "asc") : undefined,
              }}
            />
          </div>
        </div>
      </section>

      {orders.length === 0 ? (
        <EmptyState
          surface="card"
          icon={ShoppingCart}
          title={
            hasFilter ? "Энэ шүүлтэд тохирох захиалга алга" : "Захиалга алга"
          }
          description={
            hasFilter
              ? "Шүүлтүүрээ өөрчилж эсвэл цэвэрлээд дахин үзнэ үү."
              : "Худалдан авагч эхний захиалгаа өгмөгц энд харагдана."
          }
          action={
            hasFilter && (
              <Button variant="secondary" size="sm" asChild>
                <Link href="/admin/orders">Бүх захиалга харах</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <OrdersTable data={orders} sort={sort} defaultSort={defaultSort} />
          {total !== null && (
            <ServerPager
              page={pageIndex}
              perPage={ORDERS_PER_PAGE}
              total={total}
              hrefForPage={pageHref}
            />
          )}
        </>
      )}
    </div>
  );
}
