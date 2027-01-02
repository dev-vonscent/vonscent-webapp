/**
 * Бүтэн үнэртний оролцогчийн сан (0243, 0244) — бодит Postgres дээрх
 * integration тест. Бараа нь «Нэмэлт бараа»-ны бүтэн үнэртний хувилбараас
 * (нэр, хэмжээ, үнэ); зарагдах нь жинхэнэ захиалга төлөгдөх урсгалаар.
 *
 *   pnpm db:test-full-bottle-local   # локал Supabase (pnpm db:local start)
 *
 * Сценари бүр `begin … rollback` дотор — туг, оролцогч, бараа, захиалга бүгд
 * буцна. Хуваалцсан dev/prod санд санамсаргүй бичихгүйн тулд зөвхөн локал
 * хостод (127.0.0.1 / localhost) ажиллана.
 */
import type { Client } from "pg";
import { connectDb } from "./db";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✖ DATABASE_URL is not set (use --env-file=.env.localdb).");
  process.exit(1);
}
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("✖ Зөвхөн локал санд ажиллана (127.0.0.1 / localhost).");
  process.exit(1);
}

let failed = 0;
const failures: string[] = [];
let current = "";
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) console.log(`  ✓ ${name}`);
  else {
    failed++;
    failures.push(`${current}: ${name}`);
    console.log(
      `  ✖ ${name}`,
      detail === undefined ? "" : JSON.stringify(detail),
    );
  }
}

async function scenario(c: Client, name: string, fn: () => Promise<void>) {
  current = name;
  console.log(`\n${name}`);
  await c.query("begin");
  try {
    await fn();
  } catch (e) {
    failed++;
    failures.push(`${name}: алдаа`);
    console.log("  ✖ алдаа:", (e as Error).message);
  } finally {
    await c.query("rollback");
  }
}

async function one<T>(c: Client, sql: string, params: unknown[] = []) {
  const { rows } = await c.query(sql, params);
  return rows[0] as T;
}

/** Алдааны мессежийг буцаана (амжилттай бол null) — гүйлгээг таслахгүй. */
async function errorOf(c: Client, sql: string, params: unknown[] = []) {
  await c.query("savepoint e");
  try {
    await c.query(sql, params);
    await c.query("release savepoint e");
    return null;
  } catch (e) {
    await c.query("rollback to savepoint e");
    return (e as Error).message;
  }
}

async function flag(c: Client, key: string, on: boolean) {
  await c.query(
    `insert into feature_flags (key, enabled) values ($1, $2)
       on conflict (key) do update set enabled = excluded.enabled`,
    [key, on],
  );
}

async function participant(
  c: Client,
  name: string,
  opts: { auto?: boolean; deposit?: number } = {},
) {
  const { id } = await one<{ id: string }>(
    c,
    "select fb_participant_save($1::jsonb, null) as id",
    [JSON.stringify({ name, auto_reinvest: opts.auto ?? true })],
  );
  if (opts.deposit) {
    await c.query("select fb_money($1, 'deposit', $2, 'test', null)", [
      id,
      opts.deposit,
    ]);
  }
  return id;
}

/** Сайтын бүтэн үнэртэн + сангийн бараа. */
async function offering(c: Client, price: number, profitBp: number) {
  const v = await extraVariant(
    c,
    `fb-${++slugNo}`,
    "bottled",
    price,
    "local_quantity",
  );
  const { id } = await one<{ id: string }>(
    c,
    "select fb_offering_save($1::jsonb, null) as id",
    [JSON.stringify({ extra_variant_id: v, profit_bp: profitBp })],
  );
  return { o: id, v };
}

/** 0243-ын үеийн холбоогүй бараа (нэр, үнийг гараар бичсэн). */
async function legacyOffering(c: Client, price: number, profitBp: number) {
  const { id } = await one<{ id: string }>(
    c,
    `insert into fb_offerings (name, size_ml, price, profit_bp)
     values ('Legacy Aventus', 100, $1, $2) returning id`,
    [price, profitBp],
  );
  return id;
}

async function save(c: Client, id: string, patch: object) {
  const cur = await one<Record<string, unknown>>(
    c,
    "select profit_bp, lead_days_min, lead_days_max from fb_offerings where id = $1",
    [id],
  );
  await c.query("select fb_offering_save($1::jsonb, null)", [
    JSON.stringify({ ...cur, ...patch, id }),
  ]);
}

/** «Нэмэлт бараа» дээр үнэ солих (нөгөө инженерийн хуудас). */
const setVariantPrice = (c: Client, v: string, price: number) =>
  c.query("update extra_variants set price = $2 where id = $1", [v, price]);

const balance = async (c: Client, id: string) =>
  (
    await one<{ b: number }>(
      c,
      "select balance as b from fb_participants where id = $1",
      [id],
    )
  ).b;

async function join(c: Client, p: string, o: string, qty = 1) {
  await c.query("select fb_join($1, $2, $3, null)", [p, o, qty]);
}

/** Дараалал: [оролцогч, төлөв, үндсэн мөнгө] seq-ээр. */
async function queue(c: Client, o: string) {
  const { rows } = await c.query<{
    id: string;
    participant_id: string;
    status: string;
    principal: number;
  }>(
    `select id, participant_id, status::text, principal from fb_positions
      where offering_id = $1 and status in ('waiting', 'ordered') order by seq`,
    [o],
  );
  return rows;
}

const manualSale = (c: Client, o: string, qty: number, price: number) =>
  one<{ n: number }>(
    c,
    "select fb_record_manual_sale($1, $2, $3, 'test', null) as n",
    [o, qty, price],
  );

let slugNo = 0;

async function categoryId(c: Client, slug: string) {
  return (
    await one<{ id: string }>(
      c,
      "select id from extra_categories where slug = $1",
      [slug],
    )
  ).id;
}

/** Нийтэлсэн, нөөцтэй нэмэлт бараа; хувилбарын id-г буцаана. */
async function extraVariant(
  c: Client,
  slug: string,
  category: string,
  price: number,
  mode?: string,
) {
  const r = (
    await one<{ r: { id: string } }>(
      c,
      "select extras_save($1::jsonb, null) as r",
      [
        JSON.stringify({
          category_id: await categoryId(c, category),
          ...(mode ? { inventory_mode: mode } : {}),
          slug,
          name: `Test ${slug}`,
          variants: [{ label: "", price }],
        }),
      ],
    )
  ).r;
  await c.query("select extras_set_status($1, 'published', null)", [r.id]);
  const v = await one<{ id: string }>(
    c,
    "select id from extra_variants where extra_id = $1",
    [r.id],
  );
  await c.query("select extras_purchase($1, 10, 1000, null, null, '', null)", [
    v.id,
  ]);
  return v.id;
}

async function customerId(c: Client) {
  const found = await one<{ id: string } | undefined>(
    c,
    `select u.id from auth.users u join profiles p on p.id = u.id
      where p.role = 'customer' order by u.created_at limit 1`,
  );
  if (found) return found.id;
  const { id } = await one<{ id: string }>(
    c,
    `insert into auth.users (id, email, aud, role)
     values (gen_random_uuid(), 'fb-test@example.com', 'authenticated', 'authenticated')
     returning id`,
  );
  return id;
}

async function paidOrder(
  c: Client,
  variantId: string,
  price: number,
  qty: number,
) {
  const { r } = await one<{ r: { order_id: string } }>(
    c,
    "select place_order($1::jsonb, $2::jsonb) as r",
    [
      JSON.stringify({
        user_id: await customerId(c),
        contact_name: "Full bottle test",
        contact_phone: "99000000",
        ship_detail: "test",
        shipping_fee: 0,
        loyalty_used: 0,
        used_goods_consent: true,
      }),
      JSON.stringify([
        {
          kind: "extra",
          extra_variant_id: variantId,
          expected_unit_price: price,
          qty,
        },
      ]),
    ],
  );
  await c.query("select mark_order_paid($1, null, 'manual')", [r.order_id]);
  return r.order_id;
}

const salesOf = async (c: Client, o: string) =>
  await one<{ n: number; matched: number }>(
    c,
    `select count(*)::int n, count(position_id)::int matched
         from fb_sales where offering_id = $1`,
    [o],
  );

async function main() {
  const c = await connectDb(url!);
  /** Туг + нэмэлт барааны дэлгүүр нээлттэй (захиалга өгөхөд хэрэгтэй). */
  const on = async () => {
    await flag(c, "full_bottle_pool", true);
    await flag(c, "extras_shop", true);
  };
  try {
    await scenario(
      c,
      "Туг хаалттай: RPC хаалттай, trigger юу ч бичихгүй",
      async () => {
        await flag(c, "full_bottle_pool", false);
        const err = await errorOf(
          c,
          "select fb_participant_save($1::jsonb, null)",
          [JSON.stringify({ name: "A" })],
        );
        check(
          "fb_participant_save → FB_DISABLED",
          err?.includes("FB_DISABLED") ?? false,
          err,
        );

        // Нээлттэй үед холбоод, хаагаад захиалга төлөгдөхөд тооцоо орохгүй.
        await on();
        const a = await participant(c, "A", { deposit: 500000 });
        const { o, v } = await offering(c, 500000, 1000);
        await join(c, a, o);
        await flag(c, "full_bottle_pool", false);
        await paidOrder(c, v, 500000, 1);
        const s = await salesOf(c, o);
        check("борлуулалт бүртгэгдээгүй", s.n === 0, s);
        check("balance хэвээр 0", (await balance(c, a)) === 0);
      },
    );

    await scenario(
      c,
      "Бараа: нэр, хэмжээ, үнэ нэмэлт барааны хувилбараас",
      async () => {
        await on();
        const { o, v } = await offering(c, 700000, 1500);
        await c.query(
          `update extra_products set attrs = attrs || '{"bottle_ml": 125}'::jsonb
          where id = (select extra_id from extra_variants where id = $1)`,
          [v],
        );
        await save(c, o, { lead_days_min: 7, lead_days_max: 10 });
        const row = await one<{
          name: string;
          size_ml: number;
          price: number;
          linked: boolean;
        }>(
          c,
          `select name, size_ml, price, linked_at is not null as linked
           from fb_offerings where id = $1`,
          [o],
        );
        check(
          "хуулбар: нэр, 125ml, 700,000, холбосон огноо",
          row.name.startsWith("Test fb-") &&
            row.size_ml === 125 &&
            row.price === 700000 &&
            row.linked,
          row,
        );
        const other = await extraVariant(
          c,
          `fb-${++slugNo}`,
          "bottled",
          1000,
          "local_quantity",
        );
        await save(c, o, { extra_variant_id: other });
        const kept = await one<{ v: string }>(
          c,
          "select extra_variant_id as v from fb_offerings where id = $1",
          [o],
        );
        check("үүсгэсний дараа сайтын бараа солигдохгүй", kept.v === v, kept);
        const none = await errorOf(
          c,
          "select fb_offering_save($1::jsonb, null)",
          [JSON.stringify({ profit_bp: 1000 })],
        );
        check(
          "сайтын бараагүй → FB_VARIANT_REQUIRED",
          none?.includes("FB_VARIANT_REQUIRED") ?? false,
          none,
        );
      },
    );

    await scenario(
      c,
      "Цэнэглэлт, орох, татах — balance сөрөг болохгүй",
      async () => {
        await on();
        const a = await participant(c, "A", { deposit: 1000000 });
        const { o } = await offering(c, 400000, 1500);
        await join(c, a, o, 2);
        check("2 × 400,000 хасагдсан", (await balance(c, a)) === 200000);
        const err = await errorOf(c, "select fb_join($1, $2, 1, null)", [a, o]);
        check(
          "хүрэлцэхгүй → FB_INSUFFICIENT_BALANCE",
          err?.includes("FB_INSUFFICIENT_BALANCE") ?? false,
          err,
        );
        const w = await errorOf(
          c,
          "select fb_money($1, 'withdrawal', 300000, '', null)",
          [a],
        );
        check(
          "үлдэгдлээс их татах боломжгүй",
          w?.includes("FB_INSUFFICIENT_BALANCE") ?? false,
          w,
        );
        await c.query(
          "select fb_money($1, 'withdrawal', 150000, 'Хаан банк', null)",
          [a],
        );
        check("татсны дараа 50,000", (await balance(c, a)) === 50000);
        const adj = await errorOf(
          c,
          "select fb_money($1, 'adjustment', -1000, '', null)",
          [a],
        );
        check(
          "залруулга тэмдэглэлгүй → FB_INVALID",
          adj?.includes("FB_INVALID") ?? false,
          adj,
        );
        const led = await one<{ sum: number; last: number }>(
          c,
          `select sum(amount)::int sum,
                (array_agg(balance_after order by id desc))[1] last
           from fb_ledger where participant_id = $1`,
          [a],
        );
        check(
          "ledger-ийн нийлбэр = balance",
          led.sum === 50000 && led.last === 50000,
          led,
        );
        const tot = await one<{
          deposited: string;
          withdrawn: string;
          profit: string;
        }>(
          c,
          "select * from fb_participant_totals() where participant_id = $1",
          [a],
        );
        check(
          "fb_participant_totals: цэнэглэсэн 1,000,000, татсан 150,000",
          Number(tot.deposited) === 1000000 &&
            Number(tot.withdrawn) === 150000 &&
            Number(tot.profit) === 0,
          tot,
        );
      },
    );

    await scenario(
      c,
      "FIFO: зарагдахад үндсэн мөнгө + ашиг balance-д, дахин орохгүй",
      async () => {
        await on();
        const a = await participant(c, "A", { auto: true, deposit: 470000 });
        const b = await participant(c, "B", { deposit: 940000 });
        const { o, v } = await offering(c, 470000, 1000);
        await join(c, a, o);
        await join(c, b, o, 2);
        await paidOrder(c, v, 470000, 2);
        const s = await salesOf(c, o);
        check("2 ширхэг тооцогдсон", s.n === 2 && s.matched === 2, s);
        // auto_reinvest = true байсан ч (хуучин багана) дахин орохгүй.
        check("A balance = 470,000 + 47,000", (await balance(c, a)) === 517000);
        check("B balance = 470,000 + 47,000", (await balance(c, b)) === 517000);
        const q = await queue(c, o);
        check(
          "дараалалд зөвхөн B-ийн 2 дахь үлдсэн",
          q.length === 1 && q[0].participant_id === b,
          q,
        );
        const re = await one<{ n: number }>(
          c,
          "select count(*)::int n from fb_ledger where participant_id = $1 and kind = 'reinvest'",
          [a],
        );
        check("reinvest гүйлгээ байхгүй", re.n === 0, re);
      },
    );

    await scenario(
      c,
      "Нэмэлт бараанд үнэ өөрчлөгдөхөд: хуучин оролцоо хуучин үнээр, шинэ нь шинэ үнээр",
      async () => {
        await on();
        const a = await participant(c, "A", { auto: true, deposit: 1000000 });
        const { o, v } = await offering(c, 500000, 1000);
        await join(c, a, o);
        await setVariantPrice(c, v, 550000);
        await save(c, o, { profit_bp: 2000 });
        const hist = await one<{ n: number; last: number }>(
          c,
          `select count(*)::int n, (array_agg(price order by id desc))[1] last
           from fb_offering_price_history where offering_id = $1`,
          [o],
        );
        check(
          "хувийн түүх 2 мөр, сүүлийнх нь одоогийн үнэтэй",
          hist.n === 2 && hist.last === 550000,
          hist,
        );
        await paidOrder(c, v, 550000, 1);
        // Хуучин 500,000 + 10% = 50,000 (орох үеийн үнэ, хувиар).
        check(
          "balance = 500,000 + 500,000 + 50,000",
          (await balance(c, a)) === 1050000,
        );
        check("дараалал хоосон", (await queue(c, o)).length === 0);

        await join(c, a, o); // 550,000, 20%
        check(
          "шинэ оролцоо шинэ үнээр",
          (await queue(c, o))[0]?.principal === 550000,
        );

        await setVariantPrice(c, v, 0);
        const np = await errorOf(c, "select fb_join($1, $2, 1, null)", [a, o]);
        check(
          "үнэгүй хувилбар → FB_NO_PRICE",
          np?.includes("FB_NO_PRICE") ?? false,
          np,
        );
      },
    );

    await scenario(c, "Дараалал өөрчлөх", async () => {
      await on();
      const a = await participant(c, "A", { auto: true, deposit: 300000 });
      const b = await participant(c, "B", { auto: false, deposit: 300000 });
      const d = await participant(c, "D", { auto: false, deposit: 300000 });
      const { o, v } = await offering(c, 300000, 1000);
      await join(c, a, o);
      await join(c, b, o);
      await join(c, d, o);
      const q0 = await queue(c, o);
      const byP = new Map(q0.map((r) => [r.participant_id, r.id]));
      await save(c, o, { queue: [byP.get(d), byP.get(a), byP.get(b)] });
      const q1 = await queue(c, o);
      check(
        "D, A, B дараалалтай болсон",
        q1.map((r) => r.participant_id).join() === [d, a, b].join(),
        q1,
      );
      const stale = await errorOf(
        c,
        "select fb_offering_save($1::jsonb, null)",
        [
          JSON.stringify({
            id: o,
            profit_bp: 1000,
            queue: [byP.get(a), byP.get(b)],
          }),
        ],
      );
      check(
        "дутуу жагсаалт → FB_QUEUE_STALE",
        stale?.includes("FB_QUEUE_STALE") ?? false,
        stale,
      );
      const dup = await errorOf(c, "select fb_offering_save($1::jsonb, null)", [
        JSON.stringify({
          id: o,
          profit_bp: 1000,
          queue: [byP.get(a), byP.get(a), byP.get(b)],
        }),
      ]);
      check(
        "давхардсан жагсаалт → FB_QUEUE_STALE",
        dup?.includes("FB_QUEUE_STALE") ?? false,
        dup,
      );

      await paidOrder(c, v, 300000, 2);
      check("D эхэнд тул авсан", (await balance(c, d)) === 330000);
      const q2 = await queue(c, o);
      check(
        "D, A авч B үлдсэн",
        q2.map((r) => r.participant_id).join() === b &&
          (await balance(c, a)) === 330000,
        q2,
      );
    });

    await scenario(
      c,
      "Дараалал засах: урд гаргах, гаргах (мөнгө буцна)",
      async () => {
        await on();
        const a = await participant(c, "A", { deposit: 300000 });
        const b = await participant(c, "B", { deposit: 300000 });
        const d = await participant(c, "D", { deposit: 300000 });
        const { o, v } = await offering(c, 300000, 1000);
        await join(c, a, o);
        await join(c, b, o);
        await join(c, d, o);
        const q = await queue(c, o);
        const [pa, , pd] = q.map((r) => r.id);
        // D хамгийн урд, B гарна.
        await c.query("select fb_queue_edit($1, $2::uuid[], null)", [
          o,
          [pd, pa],
        ]);
        const q2 = await queue(c, o);
        check(
          "дараалал: D, A",
          q2.map((r) => r.participant_id).join() === [d, a].join(),
          q2,
        );
        check("B-ийн мөнгө буцсан", (await balance(c, b)) === 300000);
        const stale = await errorOf(
          c,
          "select fb_queue_edit($1, $2::uuid[], null)",
          [o, [pd, pd]],
        );
        check(
          "давхардсан → FB_QUEUE_STALE",
          stale?.includes("FB_QUEUE_STALE") ?? false,
          stale,
        );
        await paidOrder(c, v, 300000, 1);
        check("D түрүүлж авсан", (await balance(c, d)) === 330000);
      },
    );

    await scenario(c, "Цуцлах: зөвхөн захиалагдаагүй оролцоо", async () => {
      await on();
      const a = await participant(c, "A", { deposit: 800000 });
      const { o } = await offering(c, 400000, 1000);
      await join(c, a, o, 2);
      const { rows } = await c.query<{ id: string }>(
        "select id from fb_positions where offering_id = $1 order by seq",
        [o],
      );
      await c.query("select fb_positions_update($1::uuid[], 'ordered', null)", [
        [rows[0].id],
      ]);
      const n = await one<{ n: number }>(
        c,
        "select fb_positions_update($1::uuid[], 'cancel', null) as n",
        [rows.map((r) => r.id)],
      );
      check("захиалсан нь алгасагдаж 1 цуцлагдсан", n.n === 1, n);
      check("400,000 буцсан", (await balance(c, a)) === 400000);
      const q = await queue(c, o);
      check(
        "дараалалд захиалсан нь үлдсэн",
        q.length === 1 && q[0].status === "ordered",
        q,
      );
    });

    await scenario(
      c,
      "Сайтын захиалга төлөгдөхөд автоматаар, давхардалгүй",
      async () => {
        await on();
        const a = await participant(c, "A", { auto: false, deposit: 600000 });
        const { o, v } = await offering(c, 600000, 1200);
        await join(c, a, o);
        const order = await paidOrder(c, v, 600000, 2);
        const s = await salesOf(c, o);
        check(
          "2 ширхэг бүртгэгдсэн, 1 нь оролцоотой",
          s.n === 2 && s.matched === 1,
          s,
        );
        check("A = 600,000 + 72,000", (await balance(c, a)) === 672000);
        await c.query("select fb_settle_order($1)", [order]);
        const sync = await one<{ n: number }>(
          c,
          "select fb_sync_paid_orders() as n",
        );
        const again = await salesOf(c, o);
        check("дахин тулгахад давхардахгүй", again.n === 2 && sync.n === 0, {
          again,
          sync,
        });
        const m = await errorOf(
          c,
          "select fb_record_manual_sale($1, 1, 1, '', null)",
          [o],
        );
        check(
          "холбоотой бараанд гараар → FB_LINKED_AUTO",
          m?.includes("FB_LINKED_AUTO") ?? false,
          m,
        );
      },
    );

    await scenario(
      c,
      "Холбоогүй хуучин бараа: хадгалсан үнээр, гараар бүртгэнэ",
      async () => {
        await on();
        const a = await participant(c, "A", { auto: true, deposit: 400000 });
        const o = await legacyOffering(c, 400000, 1000);
        await join(c, a, o);
        check("хадгалсан 400,000-аар орсон", (await balance(c, a)) === 0);
        const r = await manualSale(c, o, 1, 400000);
        check("гараар 1 тооцогдсон", r.n === 1, r);
        check(
          "үндсэн мөнгө + ашиг balance-д",
          (await balance(c, a)) === 440000,
        );
        const v = await extraVariant(
          c,
          `fb-${++slugNo}`,
          "bottled",
          450000,
          "local_quantity",
        );
        await save(c, o, { extra_variant_id: v });
        const linked = await one<{ v: string; price: number }>(
          c,
          "select extra_variant_id as v, price from fb_offerings where id = $1",
          [o],
        );
        check(
          "засахдаа холбож болно, үнэ нь сайтынх",
          linked.v === v && linked.price === 450000,
          linked,
        );
      },
    );

    await scenario(
      c,
      "Холбоос: зөвхөн бүтэн үнэртэн, нэг бараанд нэг",
      async () => {
        await on();
        const box = await extraVariant(c, "fb-box", "gift-box", 30000);
        const err = await errorOf(
          c,
          "select fb_offering_save($1::jsonb, null)",
          [JSON.stringify({ profit_bp: 0, extra_variant_id: box })],
        );
        check(
          "бэлгийн хайрцаг → FB_VARIANT_NOT_SEALED",
          err?.includes("FB_VARIANT_NOT_SEALED") ?? false,
          err,
        );
        const { v } = await offering(c, 100000, 1000);
        const dup = await errorOf(
          c,
          "select fb_offering_save($1::jsonb, null)",
          [JSON.stringify({ profit_bp: 0, extra_variant_id: v })],
        );
        check(
          "давхар холбоос → FB_VARIANT_TAKEN",
          dup?.includes("FB_VARIANT_TAKEN") ?? false,
          dup,
        );
      },
    );
  } finally {
    await c.end();
  }

  console.log(
    failed === 0
      ? "\n✓ Бүгд давсан"
      : `\n✖ ${failed} алдаа:\n  ${failures.join("\n  ")}`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
