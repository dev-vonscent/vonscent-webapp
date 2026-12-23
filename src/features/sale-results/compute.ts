import type { SupabaseClient } from "@supabase/supabase-js";
import {
  resultWindows,
  salesTotals,
  type ResultLine,
  type ResultWindow,
  type SaleResults,
} from "./lib";

/*
 * Хямдралын үр дүнгийн уншилт — client-ийг дуудагч өгнө (эрх шалгалтгүй).
 * Апп дотор зөвхөн `./server`-ийн staff шалгалттай wrapper-ээр дуудна.
 */

/** Гар (нэртэй) хямдралын мөрийн шошго (0189 `order_apply_price_breakdown`). */
const MANUAL_SALE_LABEL = "Хямдрал";
const PAGE = 1000;

interface ItemRow {
  order_id: string;
  qty: number;
  unit_price: number;
  base_price: number | null;
  collection_id: string | null;
}

interface OrderRow {
  id: string;
  sale_breakdown: { label?: string; amount?: number }[] | null;
}

/** PostgREST-ийн 1000 мөрийн хязгаарыг давж бүгдийг уншина. */
async function fetchAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: unknown;
    error: { message: string } | null;
  }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data as T[] | null) ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/** Төлөгдсөн захиалгын үнэртний мөр (бэлэг биш), хугацаанд. */
function paidPerfumeLines(supabase: SupabaseClient, w: ResultWindow) {
  return supabase
    .from("order_items")
    .select(
      "order_id, qty, unit_price, base_price, collection_id, orders!inner ( created_at, payment_status )",
    )
    .eq("orders.payment_status", "paid")
    .gte("orders.created_at", w.from)
    .lt("orders.created_at", w.to)
    .eq("line_kind", "perfume")
    .eq("is_gift", false);
}

async function countPaidOrders(
  supabase: SupabaseClient,
  w: ResultWindow,
): Promise<number> {
  const { count, error } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("payment_status", "paid")
    .gte("created_at", w.from)
    .lt("created_at", w.to);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

function toLine(r: ItemRow): ResultLine {
  return {
    orderId: r.order_id,
    qty: r.qty,
    unitPrice: r.unit_price,
    basePrice: r.base_price,
  };
}

/**
 * Арга хэмжээ: мөр нь `sale_label = <нэр>` (0189). Багцын хэмнэлт мөрөнд
 * бичигддэггүй, зөвхөн `orders.sale_breakdown`-д нэрээрээ (0190/0201) —
 * тиймээс захиалгын event дүнгээс мөрийнхийг хасаж үлдсэнийг багцынх гэж
 * тооцож, тухайн арга хэмжээний багцын гишүүдийг бодит дүнд нэмнэ.
 */
export interface SaleEventResultsInput {
  name: string;
  startsAt: string;
  endsAt: string;
  collectionIds: readonly string[];
  now: number;
}

export async function computeSaleEventResults(
  supabase: SupabaseClient,
  event: SaleEventResultsInput,
): Promise<SaleResults | null> {
  const windows = resultWindows(event.startsAt, event.endsAt, event.now);
  if (!windows) return null;
  const [orders, labelled, bundleRows, before] = await Promise.all([
    fetchAll<OrderRow>((a, b) =>
      supabase
        .from("orders")
        .select("id, sale_breakdown")
        .eq("payment_status", "paid")
        .gte("created_at", windows.during.from)
        .lt("created_at", windows.during.to)
        .order("id")
        .range(a, b),
    ),
    fetchAll<ItemRow>((a, b) =>
      paidPerfumeLines(supabase, windows.during)
        .eq("sale_label", event.name)
        .order("id")
        .range(a, b),
    ),
    event.collectionIds.length === 0
      ? Promise.resolve([] as ItemRow[])
      : fetchAll<ItemRow>((a, b) =>
          paidPerfumeLines(supabase, windows.during)
            .in("collection_id", [...event.collectionIds])
            .order("id")
            .range(a, b),
        ),
    countPaidOrders(supabase, windows.before),
  ]);

  const lines = labelled.map(toLine);
  const lineDiscount = new Map<string, number>();
  for (const l of lines) {
    const d = l.basePrice != null ? Math.max(l.basePrice - l.unitPrice, 0) : 0;
    lineDiscount.set(l.orderId, (lineDiscount.get(l.orderId) ?? 0) + d * l.qty);
  }
  let bundleDiscount = 0;
  const bundleOrders = new Set<string>();
  for (const o of orders) {
    const eventAmount = (o.sale_breakdown ?? [])
      .filter((x) => x.label === event.name)
      .reduce((s, x) => s + (x.amount ?? 0), 0);
    const extra = eventAmount - (lineDiscount.get(o.id) ?? 0);
    if (extra > 0) {
      bundleDiscount += extra;
      bundleOrders.add(o.id);
    }
  }
  // Багцын гишүүд: бодит дүн нь төлсөн үнэ, хямдрал нь дээрх `extra`-д.
  const bundleLines = bundleRows
    .filter((r) => bundleOrders.has(r.order_id))
    .map((r) => ({ ...toLine(r), basePrice: null }));

  return {
    windows,
    sales: salesTotals([...lines, ...bundleLines], bundleDiscount),
    orders: { before, during: orders.length },
  };
}

/**
 * Нэртэй хямдрал: мөрөнд зөвхөн «Хямдрал» гэж бичигддэг тул энэ хямдралын
 * хэмжээнүүдээр (`product_variants.sale_id`) ба хугацаагаар тааруулна.
 * Хямдралаас хасагдсан бараа холбоосоо алддаг тул тэдгээрийн өмнөх борлуулалт
 * тоологдохгүй. Эхлэх огноогүй бол үүсгэсэн мөчөөс.
 */
export async function computeNamedSaleResults(
  supabase: SupabaseClient,
  id: string,
  now: number,
): Promise<SaleResults | null> {
  const { data: sale, error } = await supabase
    .from("sales")
    .select("starts_at, ends_at, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!sale) return null;
  const windows = resultWindows(
    (sale.starts_at as string | null) ?? (sale.created_at as string),
    sale.ends_at as string,
    now,
  );
  if (!windows) return null;

  const { data: variants, error: vErr } = await supabase
    .from("product_variants")
    .select("id")
    .eq("sale_id", id);
  if (vErr) throw new Error(vErr.message);
  const variantIds = ((variants as { id: string }[] | null) ?? []).map(
    (v) => v.id,
  );

  const [rows, during, before] = await Promise.all([
    variantIds.length === 0
      ? Promise.resolve([] as ItemRow[])
      : fetchAll<ItemRow>((a, b) =>
          paidPerfumeLines(supabase, windows.during)
            .eq("sale_label", MANUAL_SALE_LABEL)
            .in("variant_id", variantIds)
            .order("id")
            .range(a, b),
        ),
    countPaidOrders(supabase, windows.during),
    countPaidOrders(supabase, windows.before),
  ]);

  return {
    windows,
    sales: salesTotals(rows.map(toLine)),
    orders: { before, during },
  };
}
