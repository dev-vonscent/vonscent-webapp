import "server-only";
import * as Sentry from "@sentry/nextjs";
import { createClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import {
  FINANCE_DELIVERY_COST_DEFAULT,
  FINANCE_SALARY_PCT,
  QPAY_FEE_PCT,
} from "@/lib/constants";
import {
  monthRange,
  productProfits,
  type ExpenseCategory,
  type FinanceReport,
  type MonthKey,
  type ProductProfit,
} from "./lib/report";

/**
 * Санхүүгийн тайлан v2 (0218). Бүх тоо SQL-ийн aggregate — JS дотор нэмэхгүй
 * (getReportData-ийн сургамж: PostgREST-ийн мөрийн хязгаар тоог чимээгүй
 * буруу болгодог).
 */
export async function getFinanceReport(month: MonthKey): Promise<{
  report: FinanceReport | null;
  /** null = ачаалж чадсангүй (хоосон жагсаалтаас ялгана). */
  products: ProductProfit[] | null;
}> {
  const supabase = await createClient();
  if (!supabase) return { report: null, products: [] };
  const { from, to } = monthRange(month);

  const [{ data: report, error }, { data: rows, error: rowsError }] =
    await Promise.all([
      callRpc<FinanceReport>(supabase, "admin_finance_report", {
        p_from: from,
        p_to: to,
        p_qpay_pct: QPAY_FEE_PCT,
        p_salary_pct: FINANCE_SALARY_PCT,
        p_delivery_cost: FINANCE_DELIVERY_COST_DEFAULT,
      }),
      callRpc<
        {
          product_id: string;
          brand: string;
          name: string;
          ml: number;
          qty: number;
          revenue: number;
          cost: number;
        }[]
      >(supabase, "admin_finance_products", { p_from: from, p_to: to }),
    ]);
  if (error) Sentry.captureException(new Error(error.message));
  if (rowsError) Sentry.captureException(new Error(rowsError.message));

  return {
    report: report ?? null,
    products: rowsError
      ? null
      : productProfits(
          (rows ?? []).map((r) => ({
            productId: r.product_id,
            brand: r.brand,
            name: r.name,
            ml: r.ml,
            qty: Number(r.qty),
            revenue: Number(r.revenue),
            cost: Number(r.cost),
          })),
        ),
  };
}

export interface ExpenseRow {
  id: number;
  category: ExpenseCategory;
  label: string;
  amount: number;
  /** `YYYY-MM`. */
  monthFrom: string;
  /** `YYYY-MM`; null = сар бүр. */
  monthTo: string | null;
  note: string;
}

/** Бүх зардлын мөр — шинэ нь эхэнд (нийт тоо нь цөөн: сард хэдхэн). */
export async function getFinanceExpenses(): Promise<ExpenseRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("finance_expenses")
    .select("id, category, label, amount, month_from, month_to, note")
    .order("month_from", { ascending: false })
    .order("id", { ascending: false })
    .limit(500);
  return (
    (data ?? []) as {
      id: number;
      category: ExpenseCategory;
      label: string;
      amount: number;
      month_from: string;
      month_to: string | null;
      note: string;
    }[]
  ).map((r) => ({
    id: r.id,
    category: r.category,
    label: r.label,
    amount: r.amount,
    monthFrom: r.month_from.slice(0, 7),
    monthTo: r.month_to ? r.month_to.slice(0, 7) : null,
    note: r.note,
  }));
}

export interface MaterialRow {
  key: string;
  name: string;
  per: "order" | "item" | "prize";
  unitCost: number;
  onHand: number | null;
  lowThreshold: number;
  isActive: boolean;
}

export async function getMaterials(): Promise<MaterialRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("materials")
    .select("key, name, per, unit_cost, on_hand, low_threshold, is_active")
    .order("sort");
  return (
    (data ?? []) as {
      key: string;
      name: string;
      per: MaterialRow["per"];
      unit_cost: number | string;
      on_hand: number | null;
      low_threshold: number;
      is_active: boolean;
    }[]
  ).map((r) => ({
    key: r.key,
    name: r.name,
    per: r.per,
    unitCost: Number(r.unit_cost),
    onHand: r.on_hand,
    lowThreshold: r.low_threshold,
    isActive: r.is_active,
  }));
}

export interface ProductCostRow {
  productId: string;
  brand: string;
  name: string;
  status: string;
  onHandMl: number;
  reservedMl: number;
  costMl: number;
  /** Дундаж тогтоогоогүй — эх савны үнэ / ml-ээр. */
  fromBottle: boolean;
}

export async function getProductCosts(): Promise<ProductCostRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await callRpc<
    {
      product_id: string;
      brand: string;
      name: string;
      status: string;
      on_hand_ml: number;
      reserved_ml: number;
      avg_cost_ml: number | string;
      from_bottle: boolean;
    }[]
  >(supabase, "admin_finance_costs", {});
  return (data ?? []).map((r) => ({
    productId: r.product_id,
    brand: r.brand,
    name: r.name,
    status: r.status,
    onHandMl: r.on_hand_ml,
    reservedMl: r.reserved_ml,
    costMl: Number(r.avg_cost_ml),
    fromBottle: r.from_bottle,
  }));
}

export interface UnitCostRow {
  target: "vial" | "extra";
  id: string;
  label: string;
  /** Админы оруулсан үндсэн өртөг. */
  unitCost: number | null;
  /** Нэмэлт барааны ангилал («Хоосон шил», «Шилтэй ус» …) — ижил нэртэйг ялгана. */
  category: string | null;
}

/** Сав ба нэмэлт барааны (тоон нөөцтэй) үндсэн нэгжийн өртөг. */
export async function getUnitCosts(): Promise<UnitCostRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const [{ data: vials }, { data: variants }] = await Promise.all([
    supabase
      .from("vials")
      .select("id, style, ml, unit_cost")
      .order("ml")
      .order("style"),
    supabase
      .from("extra_variants")
      .select(
        "id, label, unit_cost, extra_products(name, extra_categories(name))",
      )
      .eq("inventory_mode", "local_quantity")
      .eq("is_active", true)
      .limit(500),
  ]);
  const STYLE: Record<string, string> = {
    black: "Хар",
    pink: "Ягаан",
    silver: "Мөнгөлөг",
  };
  return [
    ...(
      (vials ?? []) as {
        id: string;
        style: string | null;
        ml: number;
        unit_cost: number | string | null;
      }[]
    ).map((v) => ({
      target: "vial" as const,
      id: v.id,
      label: `Сав ${v.ml}ml${v.style ? ` · ${STYLE[v.style] ?? v.style}` : ""}`,
      unitCost: v.unit_cost === null ? null : Number(v.unit_cost),
      category: null,
    })),
    ...(
      (variants ?? []) as unknown as {
        id: string;
        label: string;
        unit_cost: number | string | null;
        extra_products: {
          name: string;
          extra_categories: { name: string } | null;
        } | null;
      }[]
    )
      .map((v) => ({
        target: "extra" as const,
        id: v.id,
        label: [v.extra_products?.name, v.label].filter(Boolean).join(" · "),
        unitCost: v.unit_cost === null ? null : Number(v.unit_cost),
        category: v.extra_products?.extra_categories?.name ?? null,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "mn")),
  ];
}

/** Бэлгийн боолтын сарын тайлан (0226 `admin_packaging_report`). */
export interface PackagingReport {
  options: {
    /** Боолт устгагдсан бол null (snapshot нь хэвээр). */
    optionId: string | null;
    name: string;
    /** Тухайн үеийн зарах үнэ — ижил нэртэй боолтыг ялгана. */
    price: number;
    isSeasonal: boolean;
    orders: number;
    revenue: number;
    cost: number;
  }[];
}

export async function getPackagingReport(
  month: MonthKey,
): Promise<PackagingReport | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { from, to } = monthRange(month);
  const { data, error } = await callRpc<PackagingReport>(
    supabase,
    "admin_packaging_report",
    { p_from: from, p_to: to },
  );
  if (error) Sentry.captureException(new Error(error.message));
  return data ?? null;
}
