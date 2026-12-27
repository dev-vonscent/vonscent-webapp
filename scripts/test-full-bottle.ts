/**
 * Бүтэн үнэртний оролцогчийн сан (0243) — бодит Postgres дээрх integration тест.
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

async function offering(
  c: Client,
  price: number,
  profitBp: number,
  extra: object = {},
) {
  const { id } = await one<{ id: string }>(
    c,
    "select fb_offering_save($1::jsonb, null) as id",
    [
      JSON.stringify({
        name: "Test Creed Aventus",
        size_ml: 100,
        price,
        profit_bp: profitBp,
        ...extra,
      }),
    ],
  );
  return id;
}

async function save(c: Client, id: string, patch: object) {
  const cur = await one<Record<string, unknown>>(
    c,
    "select * from fb_offerings where id = $1",
    [id],
  );
  await c.query("select fb_offering_save($1::jsonb, null)", [
    JSON.stringify({ ...cur, ...patch, id }),
  ]);
}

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
    participant_id: string;
    status: string;
    principal: number;
  }>(
    `select participant_id, status::text, principal from fb_positions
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

async function paidOrder(c: Client, variantId: string, price: number, qty: number) {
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
  (
    await one<{ n: number; matched: number }>(
      c,
      `select count(*)::int n, count(position_id)::int matched
         from fb_sales where offering_id = $1`,
      [o],
    )
  );

async function main() {
  const c = await connectDb(url!);
  try {
    await scenario(c, "Туг хаалттай: RPC хаалттай, trigger юу ч бичихгүй", async () => {
      await flag(c, "full_bottle_pool", false);
      const err = await errorOf(
        c,
        "select fb_participant_save($1::jsonb, null)",
        [JSON.stringify({ name: "A" })],
      );
      check("fb_participant_save → FB_DISABLED", err?.includes("FB_DISABLED") ?? false, err);

      // Нээлттэй үед холбоод, хаагаад захиалга төлөгдөхөд тооцоо орохгүй.
      await flag(c, "full_bottle_pool", true);
      await flag(c, "extras_shop", true);
      const v = await extraVariant(c, "fb-off", "bottled", 500000, "local_quantity");
      const a = await participant(c, "A", { deposit: 500000 });
      const o = await offering(c, 500000, 1000, { extra_variant_id: v });
      await join(c, a, o);
      await flag(c, "full_bottle_pool", false);
      await paidOrder(c, v, 500000, 1);
      const s = await salesOf(c, o);
      check("борлуулалт бүртгэгдээгүй", s.n === 0, s);
      check("balance хэвээр 0", (await balance(c, a)) === 0);
    });

    await scenario(c, "Цэнэглэлт, орох, татах — balance сөрөг болохгүй", async () => {
      await flag(c, "full_bottle_pool", true);
      const a = await participant(c, "A", { deposit: 1000000 });
      const o = await offering(c, 400000, 1500);
      await join(c, a, o, 2);
      check("2 × 400,000 хасагдсан", (await balance(c, a)) === 200000);
      const err = await errorOf(c, "select fb_join($1, $2, 1, null)", [a, o]);
      check("хүрэлцэхгүй → FB_INSUFFICIENT_BALANCE", err?.includes("FB_INSUFFICIENT_BALANCE") ?? false, err);
      const w = await errorOf(c, "select fb_money($1, 'withdrawal', 300000, '', null)", [a]);
      check("үлдэгдлээс их татах боломжгүй", w?.includes("FB_INSUFFICIENT_BALANCE") ?? false, w);
      await c.query("select fb_money($1, 'withdrawal', 150000, 'Хаан банк', null)", [a]);
      check("татсны дараа 50,000", (await balance(c, a)) === 50000);
      const adj = await errorOf(c, "select fb_money($1, 'adjustment', -1000, '', null)", [a]);
      check("залруулга тэмдэглэлгүй → FB_INVALID", adj?.includes("FB_INVALID") ?? false, adj);
      const led = await one<{ sum: number; last: number }>(
        c,
        `select sum(amount)::int sum,
                (array_agg(balance_after order by id desc))[1] last
           from fb_ledger where participant_id = $1`,
        [a],
      );
      check("ledger-ийн нийлбэр = balance", led.sum === 50000 && led.last === 50000, led);
      const tot = await one<{ deposited: string; withdrawn: string; profit: string }>(
        c,
        "select * from fb_participant_totals() where participant_id = $1",
        [a],
      );
      check(
        "fb_participant_totals: цэнэглэсэн 1,000,000, татсан 150,000",
        Number(tot.deposited) === 1000000 && Number(tot.withdrawn) === 150000 && Number(tot.profit) === 0,
        tot,
      );
    });

    await scenario(c, "FIFO, ашиг, автомат дахин оруулалт", async () => {
      await flag(c, "full_bottle_pool", true);
      const a = await participant(c, "A", { auto: true, deposit: 470000 });
      const b = await participant(c, "B", { auto: false, deposit: 940000 });
      const o = await offering(c, 470000, 1000);
      await join(c, a, o);
      await join(c, b, o, 2);
      const r = await manualSale(c, o, 2, 470000);
      check("2 ширхэг тооцогдсон", r.n === 2, r);
      // A: 470,000 буцаж, 47,000 ашиг, 470,000 дахин орсон → balance 47,000.
      check("A balance = ашиг 47,000", (await balance(c, a)) === 47000);
      // B: эхний оролцоо зарагдсан, автомат биш → 470,000 + 47,000.
      check("B balance = 517,000", (await balance(c, b)) === 517000);
      const q = await queue(c, o);
      check(
        "дараалал: B (2 дахь), дараа нь A (дахин орсон, төгсгөлд)",
        q.length === 2 && q[0].participant_id === b && q[1].participant_id === a,
        q,
      );
      const src = await one<{ ok: boolean }>(
        c,
        `select source_position_id is not null as ok from fb_positions
          where offering_id = $1 and participant_id = $2 and status = 'waiting'`,
        [o, a],
      );
      check("дахин орсон оролцоо эх оролцоотойгоо холбоотой", src.ok);
    });

    await scenario(c, "Үнэ өөрчлөгдөхөд: хуучин оролцоо хуучин үнээр, өссөн бол дахин орохгүй", async () => {
      await flag(c, "full_bottle_pool", true);
      const a = await participant(c, "A", { auto: true, deposit: 1000000 });
      const o = await offering(c, 500000, 1000);
      await join(c, a, o);
      await save(c, o, { price: 550000, profit_bp: 2000 });
      const hist = await one<{ n: number }>(
        c,
        "select count(*)::int n from fb_offering_price_history where offering_id = $1",
        [o],
      );
      check("үнийн түүх 2 мөр", hist.n === 2, hist);
      await manualSale(c, o, 1, 550000);
      // 500,000 (хуучин) + 10% = 50,000; үнэ өссөн тул дахин орохгүй.
      check("balance = 500,000 + 500,000 + 50,000", (await balance(c, a)) === 1050000);
      check("дараалал хоосон", (await queue(c, o)).length === 0);

      await join(c, a, o); // 550,000, 20%
      await save(c, o, { price: 520000 });
      await manualSale(c, o, 1, 520000);
      // 550,000 + 110,000 буцаж, 520,000-аар дахин орно.
      check(
        "үнэ буурсан: дахин орж, үлдэгдэл balance-д",
        (await balance(c, a)) === 1050000 - 550000 + 550000 + 110000 - 520000,
        await balance(c, a),
      );
      const q = await queue(c, o);
      check("шинэ оролцоо 520,000", q.length === 1 && q[0].principal === 520000, q);
    });

    await scenario(c, "Цуцлах: зөвхөн захиалагдаагүй оролцоо", async () => {
      await flag(c, "full_bottle_pool", true);
      const a = await participant(c, "A", { deposit: 800000 });
      const o = await offering(c, 400000, 1000);
      await join(c, a, o, 2);
      const { rows } = await c.query<{ id: string }>(
        "select id from fb_positions where offering_id = $1 order by seq",
        [o],
      );
      await c.query("select fb_positions_update($1::uuid[], 'ordered', null)", [[rows[0].id]]);
      const n = await one<{ n: number }>(
        c,
        "select fb_positions_update($1::uuid[], 'cancel', null) as n",
        [rows.map((r) => r.id)],
      );
      check("захиалсан нь алгасагдаж 1 цуцлагдсан", n.n === 1, n);
      check("400,000 буцсан", (await balance(c, a)) === 400000);
      const q = await queue(c, o);
      check("дараалалд захиалсан нь үлдсэн", q.length === 1 && q[0].status === "ordered", q);
    });

    await scenario(c, "Сайтын захиалга төлөгдөхөд автоматаар, давхардалгүй", async () => {
      await flag(c, "full_bottle_pool", true);
      await flag(c, "extras_shop", true);
      const v = await extraVariant(c, "fb-sealed", "bottled", 600000, "local_quantity");
      const a = await participant(c, "A", { auto: false, deposit: 600000 });
      const o = await offering(c, 600000, 1200, { extra_variant_id: v });
      await join(c, a, o);
      const order = await paidOrder(c, v, 600000, 2);
      const s = await salesOf(c, o);
      check("2 ширхэг бүртгэгдсэн, 1 нь оролцоотой", s.n === 2 && s.matched === 1, s);
      check("A = 600,000 + 72,000", (await balance(c, a)) === 672000);
      await c.query("select fb_settle_order($1)", [order]);
      const sync = await one<{ n: number }>(c, "select fb_sync_paid_orders() as n");
      const again = await salesOf(c, o);
      check("дахин тулгахад давхардахгүй", again.n === 2 && sync.n === 0, { again, sync });
      const m = await errorOf(c, "select fb_record_manual_sale($1, 1, 1, '', null)", [o]);
      check("холбоотой бараанд гараар → FB_LINKED_AUTO", m?.includes("FB_LINKED_AUTO") ?? false, m);
    });

    await scenario(c, "Холбоос: зөвхөн бүтэн үнэртэн, нэг бараанд нэг", async () => {
      await flag(c, "full_bottle_pool", true);
      await flag(c, "extras_shop", true);
      const box = await extraVariant(c, "fb-box", "gift-box", 30000);
      const err = await errorOf(c, "select fb_offering_save($1::jsonb, null)", [
        JSON.stringify({ name: "X", size_ml: 100, price: 1, profit_bp: 0, extra_variant_id: box }),
      ]);
      check("бэлгийн хайрцаг → FB_VARIANT_NOT_SEALED", err?.includes("FB_VARIANT_NOT_SEALED") ?? false, err);
      const v = await extraVariant(c, "fb-uniq", "bottled", 100000, "local_quantity");
      await offering(c, 100000, 1000, { extra_variant_id: v });
      const dup = await errorOf(c, "select fb_offering_save($1::jsonb, null)", [
        JSON.stringify({ name: "Y", size_ml: 100, price: 1, profit_bp: 0, extra_variant_id: v }),
      ]);
      check("давхар холбоос → FB_VARIANT_TAKEN", dup?.includes("FB_VARIANT_TAKEN") ?? false, dup);
    });

    await scenario(c, "Vonscent оролцогч ганц л байна", async () => {
      await flag(c, "full_bottle_pool", true);
      const existing = await one<{ n: number }>(
        c,
        "select count(*)::int n from fb_participants where is_house",
      );
      if (existing.n === 0) {
        await c.query("select fb_participant_save($1::jsonb, null)", [
          JSON.stringify({ name: "Vonscent", is_house: true }),
        ]);
      }
      const err = await errorOf(c, "select fb_participant_save($1::jsonb, null)", [
        JSON.stringify({ name: "Vonscent 2", is_house: true }),
      ]);
      check("2 дахь → FB_HOUSE_TAKEN", err?.includes("FB_HOUSE_TAKEN") ?? false, err);
    });
  } finally {
    await c.end();
  }

  console.log(
    failed === 0 ? "\n✓ Бүгд давсан" : `\n✖ ${failed} алдаа:\n  ${failures.join("\n  ")}`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
