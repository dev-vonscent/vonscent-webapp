"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/lib/toast";
import { mutateJson } from "@/features/admin/lib/mutate";
import { DataTable } from "@/features/admin/components/data-table";
import { LabelPrintBar } from "@/features/admin/components/label-print-bar";
import { LabelPrintedIcons } from "@/features/admin/components/label-print-controls";
import { useFeatureFlag } from "@/components/feature-flags";
import { formatPrice, formatDateTime } from "@/lib/format";
import { deliveryDayOf, formatDeliveryDay } from "@/lib/time";
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
  LABEL_PRINTABLE_ORDER_STATUSES,
  PAYMENT_STATUS_LABEL,
  PREPARABLE_ORDER_STATUSES,
  type OrderStatus,
} from "@/lib/constants";
import type { OrderRow } from "@/db/types";

const columns: ColumnDef<OrderRow, unknown>[] = [
  {
    accessorKey: "order_no",
    header: "Дугаар",
    cell: ({ row }) => (
      <Link
        href={`/admin/orders/${row.original.id}`}
        className="hover:text-gold-strong font-mono"
      >
        {row.original.order_no}
      </Link>
    ),
  },
  {
    accessorKey: "created_at",
    header: "Огноо",
    // Огноо, дүн: эхний дарахад «хамгийн сүүлийнх / хамгийн их» нь эхэнд.
    sortDescFirst: true,
    cell: ({ getValue }) => (
      <span className="text-muted-foreground">
        {formatDateTime(getValue<string>())}
      </span>
    ),
  },
  {
    id: "deliver_on",
    header: "Хүргэх өдөр",
    // Pre-orders (backlog E1) mean this is no longer "the day after the order
    // came in" — an operator planning tomorrow's run needs it on the list.
    accessorFn: (row) => deliveryDayOf(row),
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {formatDeliveryDay(deliveryDayOf(row.original))}
      </span>
    ),
  },
  {
    accessorKey: "contact_name",
    header: "Хэрэглэгч",
  },
  {
    accessorKey: "contact_phone",
    header: "Утас",
    enableSorting: false,
    cell: ({ getValue }) => (
      <span className="text-muted-foreground whitespace-nowrap">
        {getValue<string>()}
      </span>
    ),
  },
  {
    accessorKey: "total",
    header: "Дүн",
    sortDescFirst: true,
    // Money reads as a column only when the digits line up.
    meta: { align: "right" },
    cell: ({ getValue }) => (
      <span className="font-medium tabular-nums">
        {formatPrice(getValue<number>())}
      </span>
    ),
  },
  {
    accessorKey: "payment_status",
    header: "Төлбөр",
    // Төлөв, төлбөрийн утгаар эрэмбэлбэл англи түлхүүрээр (cancelled,
    // confirmed, delivered…) цэгцлэгдэж, ажлын дарааллаар биш болно. Шүүхдээ
    // дээрх chip-ээр.
    enableSorting: false,
    cell: ({ row }) => <PaymentBadge order={row.original} />,
  },
  {
    accessorKey: "status",
    header: "Төлөв",
    enableSorting: false,
    cell: ({ row }) => (
      <Badge className={ORDER_STATUS_STYLE[row.original.status]}>
        {ORDER_STATUS_LABEL[row.original.status]}
      </Badge>
    ),
  },
  {
    id: "prepared",
    header: "Бэлдсэн",
    sortDescFirst: false,
    // Өсөхөөр = бэлдээгүй нь эхэнд (сервер `prepared_at`-ийн null-ийг эхэнд
    // тавина), тиймээс эхний дарахад бэлдэх ажил дээшээ гарна.
    accessorFn: (row) => Boolean(row.prepared_at),
    cell: ({ row }) => <PreparedToggle order={row.original} />,
  },
];

/**
 * Шошгоны багана (`label_print`): хэвлэсэн шошгоны дүрс — хаяг 🖨, ус 💧,
 * хоёулаа бол хоёулаа; бичиггүй (клиент, 2026-11). Эрэмбэ: хэвлэсэн тоогоор.
 */
const labelColumn: ColumnDef<OrderRow, unknown> = {
  id: "label_printed",
  header: "Шошго",
  // Хэвлэсэн тоо нь тооцоолсон утга — өгөгдлийн сан дээр багана биш.
  enableSorting: false,
  accessorFn: (row) =>
    Number(Boolean(row.label_printed_at)) +
    Number(Boolean(row.perfume_label_printed_at)),
  cell: ({ row }) => (
    <LabelPrintedIcons
      addressAt={row.original.label_printed_at}
      perfumeAt={row.original.perfume_label_printed_at}
    />
  ),
};

function canPrintLabel(status: OrderStatus) {
  return (LABEL_PRINTABLE_ORDER_STATUSES as readonly OrderStatus[]).includes(
    status,
  );
}

function canPrepare(status: OrderStatus) {
  return (PREPARABLE_ORDER_STATUSES as readonly OrderStatus[]).includes(status);
}

/**
 * The packer ticks an order off straight from the list once it is weighed and
 * bagged, so a confirmed order cannot sit unprepared unnoticed. Optimistic:
 * the box flips at once and snaps back if the write is refused.
 */
function PreparedToggle({ order }: { order: OrderRow }) {
  const router = useRouter();
  const [checked, setChecked] = React.useState(Boolean(order.prepared_at));
  const [pending, setPending] = React.useState(false);
  React.useEffect(
    () => setChecked(Boolean(order.prepared_at)),
    [order.prepared_at],
  );

  const editable = canPrepare(order.status);
  // Pending/cancelled orders were never prepared; a dash reads as «not
  // applicable» rather than an unticked task.
  if (!editable && !checked) {
    return <span className="text-muted-foreground">—</span>;
  }

  async function onChange(next: boolean) {
    setChecked(next);
    setPending(true);
    const ok = await mutateJson(
      `/api/admin/orders/${order.id}/prepared`,
      "POST",
      { prepared: next },
      "Бэлдсэн төлөв солигдсонгүй",
    );
    setPending(false);
    if (!ok) {
      setChecked(!next);
      return;
    }
    toast.success(
      next
        ? `${order.order_no} захиалгыг бэлдсэн гэж тэмдэглэлээ.`
        : `${order.order_no} захиалгыг бэлдэгдээгүй болгож буцаалаа.`,
      next ? "Бэлдсэн" : "Бэлдэгдээгүй",
    );
    router.refresh();
  }

  return (
    <Checkbox
      checked={checked}
      disabled={!editable || pending}
      onCheckedChange={(v) => onChange(v === true)}
      aria-label={`${order.order_no} бэлдсэн`}
    />
  );
}

/**
 * Төлсөн нь жагсаалтын бараг бүх мөр тул badge болгохгүй (дуу чимээ).
 * Анхаарах ёстой нь л badge: төлөгдөөгүй, буцаагдсан, мөн «цуцалсан ч мөнгө нь
 * буцаагдаагүй» — админ гараар шилжүүлэх ёстой захиалга.
 */
function PaymentBadge({ order }: { order: OrderRow }) {
  if (order.status === "cancelled" && order.payment_status === "paid") {
    return <Badge variant="sale">Буцаах шаардлагатай</Badge>;
  }
  if (order.payment_status === "paid") {
    return (
      <span className="text-muted-foreground text-xs">
        {PAYMENT_STATUS_LABEL.paid}
      </span>
    );
  }
  return (
    <Badge variant="secondary">
      {PAYMENT_STATUS_LABEL[order.payment_status]}
    </Badge>
  );
}
export function OrdersTable({
  data,
  sort,
  defaultSort,
}: {
  data: OrderRow[];
  /** Серверийн одоогийн эрэмбэ (URL-ээс баталгаажсан, эсвэл анхдагч). */
  sort: { id: string; desc: boolean };
  /** URL-д `sort` байхгүй үеийн эрэмбэ — дахин дарж буцаах «анхдагч». */
  defaultSort: { id: string; desc: boolean };
}) {
  const labelPrint = useFeatureFlag("label_print");
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const sorting = React.useMemo<SortingState>(
    () => [{ id: sort.id, desc: sort.desc }],
    [sort.id, sort.desc],
  );
  // Эрэмбэ нь URL-д (`?sort=total&dir=desc`): сервер БҮХ захиалгыг эрэмбэлж
  // 50-ийн хуудсыг авна. Өмнө нь ачаалагдсан 50 мөрийг л хөтөч дээр
  // эрэмбэлдэг байсан тул 50-аас олон захиалгатай үед «хамгийн их дүн» худал
  // гарна. Гурав дахь дарахад (tanstack «арилгах») анхдагч руу буцна.
  const onSortingChange = React.useCallback(
    (next: SortingState) => {
      const q = new URLSearchParams(search.toString());
      const n = next[0];
      if (!n || (n.id === defaultSort.id && n.desc === defaultSort.desc)) {
        q.delete("sort");
        q.delete("dir");
      } else {
        q.set("sort", n.id);
        q.set("dir", n.desc ? "desc" : "asc");
      }
      // Эрэмбэ солигдвол 3-р хуудас утгагүй болно.
      q.delete("page");
      const qs = q.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, search, defaultSort.id, defaultSort.desc],
  );
  // Шошгонд сонгосон захиалгын id. Жагсаалт солигдоход (шүүлт, хуудас)
  // харагдахаа больсон мөрийг хасна — нүдэнд үл харагдах сонголт хэвлэгдэхгүй.
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  React.useEffect(() => {
    setSelected((prev) => {
      const visible = new Set(data.map((o) => o.id));
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [data]);

  const printable = React.useMemo(
    () => data.filter((o) => canPrintLabel(o.status)),
    [data],
  );
  // «Бүгдийг сонгох» нь хаягийн шошго нь хэвлэгдээгүйг л сонгоно — 11:00-ийн
  // дараа «Хүргэлтэд гарсан» хэвлэсэн захиалгууд давхар хэвлэгдэхгүй. Дахин
  // хэвлэх бол нэг бүрчлэн сонгоно.
  const selectAllTargets = React.useMemo(
    () => printable.filter((o) => !o.label_printed_at),
    [printable],
  );
  const allTargetsSelected =
    selectAllTargets.length > 0 &&
    selectAllTargets.every((o) => selected.has(o.id));
  const toggle = React.useCallback((id: string, on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const tableColumns = React.useMemo<ColumnDef<OrderRow, unknown>[]>(() => {
    if (!labelPrint) return columns;
    const someOn = printable.some((o) => selected.has(o.id));
    const select: ColumnDef<OrderRow, unknown> = {
      id: "select",
      enableSorting: false,
      header: () => (
        <Checkbox
          checked={
            allTargetsSelected ? true : someOn ? "indeterminate" : false
          }
          disabled={selectAllTargets.length === 0 && !someOn}
          onCheckedChange={(v) =>
            setSelected(
              v === true && selectAllTargets.length > 0
                ? new Set(selectAllTargets.map((o) => o.id))
                : new Set(),
            )
          }
          aria-label="Шошго нь хэвлэгдээгүй бүх захиалгыг сонгох"
        />
      ),
      cell: ({ row }) =>
        canPrintLabel(row.original.status) ? (
          <Checkbox
            checked={selected.has(row.original.id)}
            onCheckedChange={(v) => toggle(row.original.id, v === true)}
            aria-label={`${row.original.order_no} шошгонд сонгох`}
          />
        ) : null,
    };
    return [select, ...columns, labelColumn];
  }, [
    labelPrint,
    printable,
    selectAllTargets,
    allTargetsSelected,
    selected,
    toggle,
  ]);

  const selectedOrders = React.useMemo(
    () => printable.filter((o) => selected.has(o.id)),
    [printable, selected],
  );

  return (
    <div className="space-y-3">
      {labelPrint && (
        // Утсан дээр самбар (хэвлэгч холбох, 2 товч, цаасны тайлбар) ~430px
        // өндөр тул эхний захиалгыг дэлгэцээс түлхдэг байв. Карт бүрийн «Шошгонд
        // сонгох»-оор нэг захиалга сонгомогц гарч ирнэ; гараар хэвлэх нь
        // «Шошго хэвлэх» хуудсанд.
        <div className={selected.size === 0 ? "max-md:hidden" : undefined}>
          <LabelPrintBar
            orders={selectedOrders}
            selectAllCount={selectAllTargets.length}
            allSelected={allTargetsSelected}
            onSelectAll={() =>
              setSelected(new Set(selectAllTargets.map((o) => o.id)))
            }
            onClear={() => setSelected(new Set())}
          />
        </div>
      )}
      <DataTable
        columns={tableColumns}
        data={data}
        pageSize={0}
        dense
        // Эрэмбийг сервер хийнэ (дээрх `onSortingChange`), тиймээс утсан дээрх
        // «Эрэмбэ» сонголт ч нийт жагсаалтыг эрэмбэлнэ — 50 мөрийн зүсмэл биш.
        manualSort={{
          sorting,
          onSortingChange,
          resetLabel: "Анхдагч эрэмбэ",
        }}
        rowHref={(o) => `/admin/orders/${o.id}`}
        emptyText="Захиалга алга"
        label="Захиалгын жагсаалт"
        renderCard={(o) => (
          <div className="space-y-3">
            <Link href={`/admin/orders/${o.id}`} className="block space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono font-medium">{o.order_no}</span>
                <span className="font-medium">{formatPrice(o.total)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span>
                  {o.contact_name}
                  <span className="text-muted-foreground block text-xs">
                    {o.contact_phone}
                  </span>
                </span>
                <span className="text-muted-foreground">
                  {formatDateTime(o.created_at)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge className={ORDER_STATUS_STYLE[o.status]}>
                  {ORDER_STATUS_LABEL[o.status]}
                </Badge>
                <PaymentBadge order={o} />
              </div>
            </Link>
            {labelPrint && canPrintLabel(o.status) && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={selected.has(o.id)}
                  onCheckedChange={(v) => toggle(o.id, v === true)}
                />
                Шошгонд сонгох
                {(o.label_printed_at || o.perfume_label_printed_at) && (
                  <span className="ml-auto">
                    <LabelPrintedIcons
                      addressAt={o.label_printed_at}
                      perfumeAt={o.perfume_label_printed_at}
                    />
                  </span>
                )}
              </label>
            )}
            {/* Outside the link: a tap on the box must not open the order. */}
            {(canPrepare(o.status) || o.prepared_at) && (
              <label className="flex items-center gap-2 text-sm">
                <PreparedToggle order={o} />
                Бэлдсэн
              </label>
            )}
          </div>
        )}
      />
    </div>
  );
}
