/**
 * Санхүүгийн тайлан v2-ийн integration тест (0218, туг `finance_report`) —
 * бодит Postgres дээр.
 *
 *   pnpm db:test-finance-local    # локал Supabase (pnpm db:local start)
 *   pnpm db:test-finance-dev      # .env.dev
 *
 * test-reports.ts-ийн тусгаарлалт: fixture бүр 2031 онд, `FIN-…` брэндтэй,
 * сценари бүр `begin … rollback` дотор (туг ч мөн транзакцын дотор асна).
 */
import type { Client } from "pg";
import { connectDb } from "./db";
import { ubIso, ubIsoEnd } from "../src/features/admin/lib/date-range";
import {
  FINANCE_DELIVERY_COST_DEFAULT,
  FINANCE_SALARY_PCT,
  QPAY_FEE_PCT,
} from "../src/lib/constants";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✖ DATABASE_URL is not set (use --env-file=.env.dev).");
  process.exit(1);
}

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(name);
    console.log(
      `  ✖ ${name}`,
      detail === undefined ? "" : JSON.stringify(detail),
    );
  }
}

interface Ctx {
  staff: string;
  customer: string;
  tag: string;
}

interface Product {
  id: string;
  v5: string;
  v10: string;
}

const at = (local: string) => `${local}+08:00`;
const JAN = { from: "2031-01-01T00:00", to: "2031-01-31T23:59" };
const FEB = { from: "2031-02-01T00:00", to: "2031-02-28T23:59" };

async function makeProduct(
  c: Client,
  ctx: Ctx,
  key: string,
  { bottlePrice = 300_000, bottleMl = 100, onHand = 100 } = {},
): Promise<Product> {
  const p = await c.query<{ id: string }>(
    `insert into products (slug, name, brand, bottle_price, bottle_ml, is_active, created_at)
     values ($1, $2, $3, $4, $5, true, $6) returning id`,
    [
      `fin-${ctx.tag}-${key}`.toLowerCase(),
      `Fin ${key}`,
      `FIN-${ctx.tag}-${key}`,
      bottlePrice,
      bottleMl,
      at("2031-01-02T10:00:00"),
    ],
  );
  const id = p.rows[0].id;
  const v = await c.query<{ id: string; ml: number }>(
    `insert into product_variants (product_id, ml, price, is_active)
     values ($1, 5, 50000, true), ($1, 10, 90000, true) returning id, ml`,
    [id],
  );
  await c.query(
    `insert into inventory (product_id, on_hand_ml) values ($1, $2)
     on conflict (product_id) do update set on_hand_ml = excluded.on_hand_ml, reserved_ml = 0`,
    [id, onHand],
  );
  return {
    id,
    v5: v.rows.find((r) => r.ml === 5)!.id,
    v10: v.rows.find((r) => r.ml === 10)!.id,
  };
}

async function placeOrder(
  c: Client,
  p: Product,
  {
    ml = 10 as 5 | 10,
    qty = 1,
    shipping = 8000,
    createdAt = "2031-01-10T12:00:00",
  } = {},
) {
  const { rows } = await c.query<{ r: { order_id: string } }>(
    "select place_order($1::jsonb, $2::jsonb) as r",
    [
      JSON.stringify({
        user_id: null,
        contact_name: "Finance test",
        contact_phone: "99000000",
        ship_detail: "test",
        shipping_fee: shipping,
        coupon_code: "",
        loyalty_used: 0,
      }),
      JSON.stringify([
        { product_id: p.id, variant_id: ml === 5 ? p.v5 : p.v10, ml, qty },
      ]),
    ],
  );
  const id = rows[0].r.order_id;
  await c.query("update orders set created_at = $2 where id = $1", [
    id,
    at(createdAt),
  ]);
  return id;
}

const pay = (c: Client, id: string) =>
  c.query("select mark_order_paid($1, null, 'manual')", [id]);
const setStatus = (c: Client, id: string, s: string) =>
  c.query("select update_order_status($1, $2::order_status_t, '', null)", [
    id,
    s,
  ]);
const refund = (c: Client, id: string, restock: boolean | null = null) =>
  c.query("select mark_order_refunded($1, null, 0, $2)", [id, restock]);
const flag = (c: Client, on: boolean) =>
  c.query(
    "update feature_flags set enabled = $1 where key = 'finance_report'",
    [on],
  );

async function avgCost(c: Client, p: Product) {
  const { rows } = await c.query<{ v: string }>(
    "select perfume_cost_ml($1) as v",
    [p.id],
  );
  return Number(rows[0].v);
}

interface Report {
  sales: number;
  qpayFee: number;
  refundFee: number;
  shippingPaid: number;
  deliveryCost: number;
  revenue: number;
  goodsCost: number;
  materialCost: number;
  marketing: { total: number; coupon: number; prizeCost: number };
  salary: { auto: number; manual: number; total: number };
  ads: number;
  software: number;
  sms: number;
  other: number;
  variableCost: number;
  fixedCost: number;
  profit: number;
  netProfit: number;
  potentialProfit: number;
  saleOrders: number;
  unpriced?: { name: string; qty: number; revenue: number }[];
  deliveries: {
    orders: number;
    returns: number;
    redeliveries: number;
    total: number;
  };
}

async function report(c: Client, range = JAN): Promise<Report> {
  const { rows } = await c.query<{ r: Report }>(
    "select admin_finance_report($1, $2, $3, $4, $5) as r",
    [
      ubIso(range.from),
      ubIsoEnd(range.to),
      QPAY_FEE_PCT,
      FINANCE_SALARY_PCT,
      FINANCE_DELIVERY_COST_DEFAULT,
    ],
  );
  return rows[0].r;
}

async function materialCostOf(c: Client, orderId: string) {
  const { rows } = await c.query<{ v: number }>(
    "select order_material_cost($1) as v",
    [orderId],
  );
  return Number(rows[0].v);
}

async function scenario(
  c: Client,
  ctx: Ctx,
  name: string,
  fn: () => Promise<void>,
) {
  console.log(`\n${name}`);
  await c.query("begin");
  try {
    await c.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: ctx.staff, role: "authenticated" }),
    ]);
    await flag(c, true);
    await fn();
  } catch (e) {
    failures.push(`${name}: алдаа`);
    console.log("  ✖ алдаа:", (e as Error).message);
  } finally {
    await c.query("rollback");
  }
}

async function main() {
  const c = await connectDb(url!);
  const staff = await c.query<{ id: string }>(
    "select id from profiles where role in ('super_admin','operator') order by created_at limit 1",
  );
  const cust = await c.query<{ id: string }>(
    "select id from profiles where role = 'customer' order by created_at limit 1",
  );
  if (!staff.rows[0] || !cust.rows[0]) {
    throw new Error("Санд staff ба customer хэрэглэгч хэрэгтэй.");
  }
  const ctx: Ctx = {
    staff: staff.rows[0].id,
    customer: cust.rows[0].id,
    tag: Date.now().toString(36).toUpperCase(),
  };
  const clash = await c.query<{ n: string }>(
    "select count(*) n from orders where created_at >= '2031-01-01'",
  );
  if (Number(clash.rows[0].n) > 0) {
    throw new Error("Санд 2031 оны захиалга байна — тусгаарлалт эвдэрнэ.");
  }

  await scenario(c, ctx, "A) Хөдөлгөөнт дундаж (слайд 7, Арга 1)", async () => {
    const p = await makeProduct(c, ctx, "A");
    check("эхний өртөг = эх сав / ml = 3,000", (await avgCost(c, p)) === 3000);
    // 30ml үлдсэн дээр 100ml-ийг 450,000-аар.
    await c.query(
      "update inventory set on_hand_ml = 30 where product_id = $1",
      [p.id],
    );
    await c.query(
      "select restock_inventory($1, 100, 'restock', null, 450000)",
      [p.id],
    );
    const avg = await avgCost(c, p);
    check(
      "дундаж = (3,000×30 + 450,000) / 130 ≈ 4,153.85",
      Math.abs(avg - 540000 / 130) < 0.01,
      avg,
    );
    await c.query("select restock_inventory($1, -10, 'засвар', null, 0)", [
      p.id,
    ]);
    check("хасалт дундажийг өөрчлөхгүй", (await avgCost(c, p)) === avg);
    await c.query("select restock_inventory($1, 5, 'засвар', null, 0)", [p.id]);
    check(
      "өртөггүй нэмэлт дундажийг өөрчлөхгүй",
      (await avgCost(c, p)) === avg,
    );
  });

  await scenario(c, ctx, "B) Төлбөр → өртөг, материалын snapshot", async () => {
    const p = await makeProduct(c, ctx, "B");
    const id = await placeOrder(c, p, { ml: 10, qty: 2 });
    await pay(c, id);
    const line = await c.query<{ cost_amount: number }>(
      "select cost_amount from order_items where order_id = $1",
      [id],
    );
    check(
      "мөрийн өртөг = 20ml × 3,000 = 60,000",
      line.rows[0].cost_amount === 60000,
      line.rows,
    );
    const o = await c.query<{ material_cost: number }>(
      "select material_cost from orders where id = $1",
      [id],
    );
    const expected = await materialCostOf(c, id);
    check(
      "материал = захиалгын 574 + хаяг 24×2 + сав×2",
      o.rows[0].material_cost === expected && expected >= 574 + 48,
      { snap: o.rows[0].material_cost, expected },
    );
    const mv = await c.query<{ material_key: string; delta: number }>(
      "select material_key, delta from material_movements where order_id = $1 order by 1",
      [id],
    );
    check(
      "материалын хөдөлгөөн: 4 захиалгын + усны хаяг −2",
      mv.rows.length === 5 &&
        mv.rows.find((r) => r.material_key === "item_label")?.delta === -2,
      mv.rows,
    );
    // Дундаж өөрчлөгдсөн ч snapshot хөдлөхгүй.
    await c.query(
      "select restock_inventory($1, 100, 'restock', null, 900000)",
      [p.id],
    );
    const r = await report(c);
    check(
      "тайлангийн барааны зардал = snapshot",
      r.goodsCost === 60000,
      r.goodsCost,
    );
    check("борлуулалт = 180,000", r.sales === 180000, r.sales);
    check(
      "Орлого = Борлуулалт − QPay − (хүргэлт − төлсөн хүргэлт) + шимтгэл",
      r.revenue ===
        r.sales - r.qpayFee - (r.deliveryCost - r.shippingPaid) + r.refundFee,
      r,
    );
    const old = (
      await c.query<Record<string, string>>(
        "select * from admin_report_finance($1, $2, $3)",
        [ubIso(JAN.from), ubIsoEnd(JAN.to), QPAY_FEE_PCT],
      )
    ).rows[0];
    check(
      "хуучин тайлантай таарна: борлуулалт, QPay, захиалгын тоо",
      r.sales === Number(old.net_sales) &&
        r.qpayFee === Number(old.qpay_fee) &&
        r.saleOrders === Number(old.sale_orders),
      { new: [r.sales, r.qpayFee, r.saleOrders], old },
    );
    check(
      "хүргэлтийн зардал = анхдагч 8,000",
      r.deliveryCost === 8000,
      r.deliveryCost,
    );
    check("Ашиг = Орлого − Бараа", r.profit === r.revenue - r.goodsCost);
    check(
      "Цэвэр ашиг = Орлого − (Тогтмол + Хувьсах)",
      r.netProfit === r.revenue - (r.fixedCost + r.variableCost),
    );
    check(
      "Хувьсах = Материал + Бараа + Маркетинг",
      r.variableCost === r.materialCost + r.goodsCost + r.marketing.total,
    );
    check(
      "Цалин = Орлогын 12%",
      r.salary.auto === Math.round((r.revenue * FINANCE_SALARY_PCT) / 100),
      r.salary,
    );
    check(
      "Боломжит = Цэвэр + Маркетинг",
      r.potentialProfit === r.netProfit + r.marketing.total,
    );
  });

  await scenario(
    c,
    ctx,
    "C) Туг хаалттай → snapshot, хөдөлгөөн бичигдэхгүй",
    async () => {
      await flag(c, false);
      const p = await makeProduct(c, ctx, "C");
      const id = await placeOrder(c, p);
      await pay(c, id);
      const line = await c.query<{ cost_amount: number | null }>(
        "select cost_amount from order_items where order_id = $1",
        [id],
      );
      const mv = await c.query(
        "select 1 from material_movements where order_id = $1",
        [id],
      );
      check("cost_amount null", line.rows[0].cost_amount === null);
      check("материалын хөдөлгөөн алга", mv.rowCount === 0);
      await flag(c, true);
      const r = await report(c);
      check(
        "тайлан одоогийн өртгөөр нөхнө (10ml × 3,000)",
        r.goodsCost === 30000,
        r.goodsCost,
      );
    },
  );

  await scenario(
    c,
    ctx,
    "D) Хүргэхээс өмнө цуцлаад буцаасан → бүх зардал урвуу",
    async () => {
      const p = await makeProduct(c, ctx, "D");
      const id = await placeOrder(c, p);
      await pay(c, id);
      await setStatus(c, id, "cancelled");
      const back = await c.query<{ s: number }>(
        "select coalesce(sum(delta), 0)::int s from material_movements where order_id = $1",
        [id],
      );
      check(
        "цуцлахад материал нөөцөд буцсан (нийт 0)",
        back.rows[0].s === 0,
        back.rows,
      );
      await refund(c, id);
      await c.query("update orders set refunded_at = $2 where id = $1", [
        id,
        at("2031-01-12T12:00:00"),
      ]);
      const r = await report(c);
      check("борлуулалт 0", r.sales === 0, r.sales);
      check("барааны зардал 0", r.goodsCost === 0, r.goodsCost);
      check("материал 0", r.materialCost === 0, r.materialCost);
      check("хүргэлтийн зардал 0", r.deliveryCost === 0, r.deliveryCost);
      check("буцаалт хүргэлтийн тоонд орохгүй", r.deliveries.returns === 0);
      // 0231: хүргэгдээгүй захиалга хүргэлтийн тоо, дунджид орохгүй.
      check(
        "цуцлагдсан захиалга хүргэлтийн тоонд орохгүй",
        r.deliveries.orders === 0 && r.deliveries.total === 0,
        r.deliveries,
      );
    },
  );

  await scenario(
    c,
    ctx,
    "E) Хүргэсний дараах буцаалт (нөөцөд буцаасан)",
    async () => {
      const p = await makeProduct(c, ctx, "E");
      const id = await placeOrder(c, p);
      await pay(c, id);
      await setStatus(c, id, "shipping");
      await setStatus(c, id, "delivered");
      await refund(c, id, true);
      await c.query("update orders set refunded_at = $2 where id = $1", [
        id,
        at("2031-01-15T12:00:00"),
      ]);
      const r = await report(c);
      check(
        "барааны зардал урвуу (нөөцөд буцсан)",
        r.goodsCost === 0,
        r.goodsCost,
      );
      check("материал хэрэглэгдсэн хэвээр", r.materialCost > 0, r.materialCost);
      check(
        "хүргэлтийн зардал хэвээр",
        r.deliveryCost === 8000,
        r.deliveryCost,
      );
      check(
        "хүргэлтийн тоо +1 (буцаалт)",
        r.deliveries.total === 2,
        r.deliveries,
      );
    },
  );

  await scenario(
    c,
    ctx,
    "F) Гараар оруулсан зардал ба хүргэлтийн засвар",
    async () => {
      const p = await makeProduct(c, ctx, "F");
      const id = await placeOrder(c, p, { shipping: 8000 });
      await pay(c, id);
      await c.query(
        "update orders set delivery_cost = 25000, redelivery_count = 1 where id = $1",
        [id],
      );
      // Санд аль хэдийн байгаа давтагдах зардлаас үл хамаарахын тулд зөрүүгээр.
      const base = await report(c);
      const baseFeb = await report(c, FEB);
      await c.query(
        `insert into finance_expenses (category, label, amount, month_from, month_to)
       values ('software', 'Vercel', 70000, '2030-11-01', null),
              ('ads', 'Meta', 300000, '2031-01-01', '2031-01-01'),
              ('salary', 'Туслах', 500000, '2031-01-01', '2031-01-01')`,
      );
      const jan = await report(c);
      const feb = await report(c, FEB);
      check(
        "давтагдах Software сар бүр",
        jan.software - base.software === 70000 &&
          feb.software - baseFeb.software === 70000,
      );
      check(
        "нэг сарын сурталчилгаа зөвхөн 1-р сард",
        jan.ads - base.ads === 300000 && feb.ads === baseFeb.ads,
      );
      check(
        "гар цалин нэмэгдэнэ",
        jan.salary.manual - base.salary.manual === 500000,
        jan.salary,
      );
      check(
        "хүргэлтийн засвар (орон нутгийн дайвар)",
        jan.deliveryCost === 25000,
      );
      check(
        "дахин хүргэлт тоонд",
        jan.deliveries.redeliveries === 1,
        jan.deliveries,
      );
      check(
        "Тогтмол = Software + SMS + Цалин + Сурталчилгаа + Бусад",
        jan.fixedCost ===
          jan.software + jan.sms + jan.salary.total + jan.ads + jan.other,
      );
    },
  );

  await scenario(c, ctx, "G) Тооллого ба материал худалдан авалт", async () => {
    const p = await makeProduct(c, ctx, "G");
    await c.query("select finance_set_product_cost($1, 80, 2500, $2)", [
      p.id,
      ctx.staff,
    ]);
    const i = await c.query<{ on_hand_ml: number; avg_cost_ml: string }>(
      "select on_hand_ml, avg_cost_ml from inventory where product_id = $1",
      [p.id],
    );
    check(
      "тооллого: үлдэгдэл 80, 1ml 2,500",
      i.rows[0].on_hand_ml === 80 && Number(i.rows[0].avg_cost_ml) === 2500,
      i.rows[0],
    );
    const before = await c.query<{ unit_cost: string }>(
      "select unit_cost from materials where key = 'seal'",
    );
    const sealCost = Number(before.rows[0].unit_cost);
    await c.query("select material_set_count('seal', 100, '', $1)", [
      ctx.staff,
    ]);
    await c.query("select material_purchase('seal', 100, 25, null, '', $1)", [
      ctx.staff,
    ]);
    const m = await c.query<{ on_hand: number; unit_cost: string }>(
      "select on_hand, unit_cost from materials where key = 'seal'",
    );
    check(
      "лац: 200 ширхэг, дундаж (хуучин×100 + 25×100)/200",
      m.rows[0].on_hand === 200 &&
        Number(m.rows[0].unit_cost) ===
          Math.round(((sealCost * 100 + 2500) / 200) * 100) / 100,
      m.rows[0],
    );
  });

  await scenario(
    c,
    ctx,
    "H) Боолттой захиалгыг хүргэсний дараа буцаасан (0231)",
    async () => {
      const p = await makeProduct(c, ctx, "H");
      const id = await placeOrder(c, p);
      // Бэлгийн боолт (0226) — total-д багтана.
      await c.query(
        "update orders set packaging_fee = 3900, total = total + 3900 where id = $1",
        [id],
      );
      await pay(c, id);
      await setStatus(c, id, "shipping");
      await setStatus(c, id, "delivered");
      await refund(c, id, true);
      await c.query("update orders set refunded_at = $2 where id = $1", [
        id,
        at("2031-01-15T12:00:00"),
      ]);
      const ev = await c.query<{ shipping: number; cash: number }>(
        "select shipping, cash from admin_report_events($1, $2, 1) where order_id = $3 and kind = 'refund'",
        [ubIso(JAN.from), ubIsoEnd(JAN.to), id],
      );
      check(
        "буцаалтын хүргэлт 0 (боолтыг хүргэлт гэж тоолохгүй)",
        ev.rows[0]?.shipping === 0,
        ev.rows,
      );
      const r = await report(c);
      check("борлуулалт 0 (бараа + боолт буцсан)", r.sales === 0, r.sales);
      check(
        "төлсөн хүргэлт хэвээр 8,000",
        r.shippingPaid === 8000,
        r.shippingPaid,
      );
    },
  );

  await scenario(
    c,
    ctx,
    "I) Материалыг идэвхгүй болгосны дараа төлөв солих (0231)",
    async () => {
      const p = await makeProduct(c, ctx, "I");
      const id = await placeOrder(c, p);
      await pay(c, id);
      await c.query("update materials set on_hand = 100 where key = 'seal'");
      await c.query(
        "update materials set is_active = false where key = 'seal'",
      );
      await setStatus(c, id, "shipping");
      const a = await c.query<{ on_hand: number }>(
        "select on_hand from materials where key = 'seal'",
      );
      check(
        "идэвхгүй материал нөөцөд буцахгүй",
        a.rows[0].on_hand === 100,
        a.rows,
      );
      await c.query("update materials set is_active = true where key = 'seal'");
      await setStatus(c, id, "delivered");
      const b = await c.query<{ on_hand: number }>(
        "select on_hand from materials where key = 'seal'",
      );
      check(
        "дахин идэвхжүүлэхэд давхар хасагдахгүй",
        b.rows[0].on_hand === 100,
        b.rows,
      );
    },
  );

  await scenario(
    c,
    ctx,
    "J) Туг нээгдэхээс өмнө төлөгдсөн захиалга (0231)",
    async () => {
      await flag(c, false);
      const p = await makeProduct(c, ctx, "J");
      const id = await placeOrder(c, p);
      await pay(c, id);
      await flag(c, true);
      await c.query(
        "update materials set on_hand = 100 where key = 'kraft_bag'",
      );
      await setStatus(c, id, "shipping");
      const m = await c.query<{ on_hand: number }>(
        "select on_hand from materials where key = 'kraft_bag'",
      );
      check(
        "snapshot-гүй захиалгаас материал хасагдахгүй (тооллогод орсон)",
        m.rows[0].on_hand === 100,
        m.rows,
      );
    },
  );

  await scenario(c, ctx, "K) Өртөггүй зарагдсан бараа (0231)", async () => {
    const p = await makeProduct(c, ctx, "K", { bottlePrice: 0 });
    const id = await placeOrder(c, p);
    await pay(c, id);
    const r = await report(c);
    check(
      "өртөггүй үнэртэн анхааруулгад",
      (r.unpriced ?? []).some((u) => u.name.includes(`FIN-${ctx.tag}-K`)),
      r.unpriced,
    );
  });

  await c.end();
  console.log(`\n${passed} тэнцсэн, ${failures.length} унасан.`);
  if (failures.length) {
    console.log("Унасан:");
    for (const f of failures) console.log(`  - ${f}`);
  }
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
