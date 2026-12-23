/**
 * Бүтэн үнэртэнд купон үйлчлэхгүй (0238) — бодит Postgres дээрх integration тест.
 *
 *   pnpm db:test-coupon-sealed-local   # локал Supabase (pnpm db:local start)
 *
 * Сценари бүр `begin … rollback` дотор — туг, бараа, купон бүгд буцна.
 * Хуваалцсан dev/prod санд санамсаргүй бичихгүйн тулд зөвхөн локал хостод
 * (127.0.0.1 / localhost) ажиллана.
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

async function flag(c: Client, key: string, on: boolean) {
  await c.query(
    `insert into feature_flags (key, enabled) values ($1, $2)
       on conflict (key) do update set enabled = excluded.enabled`,
    [key, on],
  );
}

async function categoryId(c: Client, slug: string) {
  return (
    await one<{ id: string }>(
      c,
      "select id from extra_categories where slug = $1",
      [slug],
    )
  ).id;
}

interface Extra {
  extraId: string;
  variantId: string;
  price: number;
}

/** Нийтэлсэн, нөөцтэй нэмэлт бараа. */
async function publish(
  c: Client,
  slug: string,
  category: string,
  price: number,
  mode?: string,
  extra: object = {},
): Promise<Extra> {
  const r = (
    await one<{ r: { id: string } }>(c, "select extras_save($1::jsonb, null) as r", [
      JSON.stringify({
        category_id: await categoryId(c, category),
        ...(mode ? { inventory_mode: mode } : {}),
        slug,
        name: `Test ${slug}`,
        variants: [{ label: "", price }],
        ...extra,
      }),
    ])
  ).r;
  await c.query("select extras_set_status($1, 'published', null)", [r.id]);
  const v = await one<{ id: string }>(
    c,
    "select id from extra_variants where extra_id = $1",
    [r.id],
  );
  if (mode !== "leftover_liquid") {
    await c.query(
      "select extras_purchase($1, 10, 1000, null, null, '', null)",
      [v.id],
    );
  }
  return { extraId: r.id, variantId: v.id, price };
}

/** Бүтэн (лацтай) үнэртэн: «Шилтэй ус» + local_quantity. */
const sealed = (c: Client, slug: string, price: number) =>
  publish(c, slug, "bottled", price, "local_quantity");
/** Энгийн нэмэлт бараа (бэлгийн хайрцаг) — купонд хамрагдана. */
const box = (c: Client, slug: string, price: number) =>
  publish(c, slug, "gift-box", price);

interface Line {
  kind: "perfume" | "extra";
  product_id?: string;
  variant_id?: string;
  ml?: number;
  extra_variant_id?: string;
  expected_unit_price?: number;
  qty: number;
}

const extraLine = (e: Extra, qty = 1): Line => ({
  kind: "extra",
  extra_variant_id: e.variantId,
  expected_unit_price: e.price,
  qty,
});

interface Perfume {
  product_id: string;
  variant_id: string;
  ml: number;
  price: number;
}

/** Декантын нөөцтэй, идэвхтэй 10ml хэмжээ. */
async function perfume10(c: Client): Promise<Perfume> {
  return one<Perfume>(
    c,
    `select i.product_id, pv.id as variant_id, pv.ml, variant_price(pv.*) as price
       from inventory i
       join products p on p.id = i.product_id and p.status = 'active'
       join product_variants pv on pv.product_id = p.id and pv.ml = 10 and pv.is_active
      where i.on_hand_ml - i.reserved_ml >= 200 and variant_price(pv.*) > 0
      order by i.product_id limit 1`,
  );
}
const perfumeLine = (p: Perfume, qty = 1): Line => ({
  kind: "perfume",
  product_id: p.product_id,
  variant_id: p.variant_id,
  ml: p.ml,
  qty,
});

async function customerId(c: Client) {
  return (
    await one<{ id: string }>(
      c,
      `select u.id from auth.users u join profiles p on p.id = u.id
        where p.role = 'customer' order by u.created_at limit 1`,
    )
  ).id;
}

async function coupon(
  c: Client,
  code: string,
  type: "percent" | "fixed",
  value: number,
  minSubtotal = 0,
) {
  await c.query(
    `insert into coupons (code, user_id, type, value, min_subtotal, max_uses, is_active)
     values ($1, null, $2, $3, $4, 10, true)`,
    [code, type, value, minSubtotal],
  );
}

async function usage(c: Client, code: string) {
  return one<{ used: number; redemptions: number }>(
    c,
    `select c.used_count as used,
            (select count(*)::int from coupon_redemptions r
              where r.coupon_id = c.id and r.cancelled_at is null) as redemptions
       from coupons c where c.code = $1`,
    [code],
  );
}

interface Summary {
  order_id: string;
  subtotal: number;
  discount: number;
  loyalty_used: number;
  total: number;
}

async function order(
  c: Client,
  lines: Line[],
  opts: { user: string; coupon?: string; loyalty?: number; expected?: object },
): Promise<Summary> {
  const { rows } = await c.query<{ r: Summary }>(
    "select place_order($1::jsonb, $2::jsonb) as r",
    [
      JSON.stringify({
        user_id: opts.user,
        contact_name: "Coupon sealed test",
        contact_phone: "99000000",
        ship_detail: "test",
        shipping_fee: 0,
        coupon_code: opts.coupon ?? null,
        loyalty_used: opts.loyalty ?? 0,
        used_goods_consent: true,
        ...(opts.expected ? { expected: opts.expected } : {}),
      }),
      JSON.stringify(lines),
    ],
  );
  return rows[0].r;
}

async function orderError(
  c: Client,
  lines: Line[],
  opts: Parameters<typeof order>[2],
) {
  await c.query("savepoint o");
  try {
    await order(c, lines, opts);
    await c.query("release savepoint o");
    return null;
  } catch (e) {
    await c.query("rollback to savepoint o");
    return (e as Error).message;
  }
}

/** Урьдчилсан шалгалт — route-ийн дуудлагатай ижил хоёр RPC. */
async function preview(
  c: Client,
  code: string,
  subtotal: number,
  extras: { variantId: string; qty: number }[],
  user: string,
) {
  const ex = (
    await one<{ r: { total: number; amount: number; variant_ids: string[] } }>(
      c,
      "select coupon_excluded_extras($1::jsonb) as r",
      [
        JSON.stringify(
          extras.map((e) => ({ extra_variant_id: e.variantId, qty: e.qty })),
        ),
      ],
    )
  ).r;
  const r = (
    await one<{
      r: { valid: boolean; discount: number; reason?: string; base?: number };
    }>(c, "select validate_coupon_cart($1, $2, $3, $4) as r", [
      code,
      subtotal,
      ex.amount,
      user,
    ])
  ).r;
  return { ...r, excluded: ex };
}

async function main() {
  const c = await connectDb(url!);
  try {
    await scenario(c, "1. Туг хаалттай → хуучин дүрэм (бүх сагсаар)", async () => {
      await flag(c, "extras_shop", true);
      await flag(c, "coupon_sealed_exclusion", false);
      const user = await customerId(c);
      const s = await sealed(c, "t-cs-off-sealed", 300000);
      const b = await box(c, "t-cs-off-box", 50000);
      await coupon(c, "TCSOFF", "percent", 10);
      const o = await order(c, [extraLine(s), extraLine(b)], {
        user,
        coupon: "TCSOFF",
      });
      check("10% нь бүх 350,000₮-өөс = 35,000₮", o.discount === 35000, o);
      const ex = await one<{ r: { amount: number } }>(
        c,
        "select coupon_excluded_extras($1::jsonb) as r",
        [JSON.stringify([{ extra_variant_id: s.variantId, qty: 1 }])],
      );
      check("excluded = 0", ex.r.amount === 0, ex.r);
    });

    await scenario(c, "2. Зөвхөн бүтэн сав → купон үйлчлэхгүй, V point хэвийн", async () => {
      await flag(c, "extras_shop", true);
      await flag(c, "coupon_sealed_exclusion", true);
      const user = await customerId(c);
      await c.query("update profiles set loyalty_points = 20000 where id = $1", [
        user,
      ]);
      const s = await sealed(c, "t-cs-only", 300000);
      await coupon(c, "TCSONLY", "percent", 10);
      await coupon(c, "TCSONLYF", "fixed", 10000);

      const p = await preview(c, "TCSONLY", 300000, [{ variantId: s.variantId, qty: 1 }], user);
      check(
        "урьдчилсан шалгалт → NO_ELIGIBLE_ITEMS",
        !p.valid && p.reason === "NO_ELIGIBLE_ITEMS",
        p,
      );
      check("хамрагдахгүй хувилбарт бүтэн сав", p.excluded.variant_ids.includes(s.variantId), p.excluded);
      const pf = await preview(c, "TCSONLYF", 300000, [{ variantId: s.variantId, qty: 1 }], user);
      check("мөнгөн купон ч NO_ELIGIBLE_ITEMS", pf.reason === "NO_ELIGIBLE_ITEMS", pf);

      const o = await order(c, [extraLine(s)], {
        user,
        coupon: "TCSONLY",
        loyalty: 15000,
        expected: {
          subtotal: 300000,
          discount: 0,
          loyalty_used: 15000,
          shipping_fee: 0,
          total: 285000,
        },
      });
      check("хасалт 0₮", o.discount === 0, o);
      check("V point 15,000₮ хэрэглэгдсэн", o.loyalty_used === 15000, o);
      check("нийт = 300,000 − 15,000", o.total === 285000, o);
      const u = await usage(c, "TCSONLY");
      check("купон ашигласанд тооцогдоогүй", u.used === 0 && u.redemptions === 0, u);
    });

    await scenario(c, "3. Зөвхөн хамрагдах бараа → хуучин ажиллагаа", async () => {
      await flag(c, "extras_shop", true);
      await flag(c, "coupon_sealed_exclusion", true);
      const user = await customerId(c);
      const pf = await perfume10(c);
      const b = await box(c, "t-cs-elig-box", 20000);
      const left = await publish(c, "t-cs-elig-left", "bottled", 30000, "leftover_liquid", {
        leftover: { product_id: pf.product_id, remaining_ml: 5, full_ml: 100 },
      });
      await coupon(c, "TCSELIG", "percent", 10);
      const subtotal = pf.price + 20000 + 30000;
      const old = await one<{ r: { discount: number } }>(
        c,
        "select validate_coupon('TCSELIG', $1, $2) as r",
        [subtotal, user],
      );
      const o = await order(c, [perfumeLine(pf), extraLine(b), extraLine(left)], {
        user,
        coupon: "TCSELIG",
      });
      check("хасалт = validate_coupon (хуучин)", o.discount === old.r.discount, {
        o,
        old: old.r,
      });
      check("үлдэгдэлтэй шил хамрагдана", o.discount === Math.floor(subtotal / 10), o);
      check("ашигласанд тооцогдсон", (await usage(c, "TCSELIG")).used === 1);
    });

    await scenario(c, "4. Холимог сагс — хувийн купон", async () => {
      await flag(c, "extras_shop", true);
      await flag(c, "coupon_sealed_exclusion", true);
      const user = await customerId(c);
      const s = await sealed(c, "t-cs-mix-sealed", 300000);
      const b = await box(c, "t-cs-mix-box", 50000);
      await coupon(c, "TCSPCT", "percent", 10);
      const p = await preview(c, "TCSPCT", 350000, [
        { variantId: s.variantId, qty: 1 },
        { variantId: b.variantId, qty: 1 },
      ], user);
      check("урьдчилсан: 5,000₮, суурь 50,000₮", p.valid && p.discount === 5000 && p.base === 50000, p);
      check(
        "хамрагдахгүйд зөвхөн бүтэн сав",
        p.excluded.variant_ids.length === 1 && p.excluded.variant_ids[0] === s.variantId,
        p.excluded,
      );
      const o = await order(c, [extraLine(s), extraLine(b)], {
        user,
        coupon: "TCSPCT",
        expected: { subtotal: 350000, discount: 5000, loyalty_used: 0, shipping_fee: 0, total: 345000 },
      });
      check("эцсийн хасалт 5,000₮ (бүтэн савнаас 0₮)", o.discount === 5000 && o.total === 345000, o);
      check("ашигласанд тооцогдсон", (await usage(c, "TCSPCT")).used === 1);

      // Клиент хуучин (бүх сагсны) дүнгээр баталсан бол — нэхэмжлэлээс өмнө зогсоно.
      await coupon(c, "TCSPCT2", "percent", 10);
      const err = await orderError(c, [extraLine(s), extraLine(b)], {
        user,
        coupon: "TCSPCT2",
        expected: { subtotal: 350000, discount: 35000, loyalty_used: 0, shipping_fee: 0, total: 315000 },
      });
      check("хуучин хасалтаар баталбал COUPON_CHANGED", err?.includes("COUPON_CHANGED") ?? false, err);

      // Тоо ширхэг: бүтэн сав 2 → хасалт хэвээр; хайрцаг 2 → 10,000₮.
      await coupon(c, "TCSPCT3", "percent", 10);
      const p2 = await preview(c, "TCSPCT3", 650000, [
        { variantId: s.variantId, qty: 2 },
        { variantId: b.variantId, qty: 1 },
      ], user);
      check("бүтэн сав ×2 → 5,000₮ хэвээр", p2.discount === 5000, p2);
      const p3 = await preview(c, "TCSPCT3", 400000, [
        { variantId: s.variantId, qty: 1 },
        { variantId: b.variantId, qty: 2 },
      ], user);
      check("хайрцаг ×2 → 10,000₮", p3.discount === 10000, p3);
      const o3 = await order(c, [extraLine(s), extraLine(b, 2)], {
        user,
        coupon: "TCSPCT3",
        expected: { subtotal: 400000, discount: 10000, loyalty_used: 0, shipping_fee: 0, total: 390000 },
      });
      check("эцсийн дүн урьдчилсантай таарна", o3.discount === 10000 && o3.total === 390000, o3);
    });

    await scenario(c, "5. Холимог сагс — мөнгөн купон ба доод босго", async () => {
      await flag(c, "extras_shop", true);
      await flag(c, "coupon_sealed_exclusion", true);
      const user = await customerId(c);
      const s = await sealed(c, "t-cs-fix-sealed", 300000);
      const small = await box(c, "t-cs-fix-box", 8000);
      await coupon(c, "TCSFIX", "fixed", 10000);
      const o = await order(c, [extraLine(s), extraLine(small)], {
        user,
        coupon: "TCSFIX",
        expected: { subtotal: 308000, discount: 8000, loyalty_used: 0, shipping_fee: 0, total: 300000 },
      });
      check("10,000₮ купон → 8,000₮ (хамрагдах дүнгээс хэтрэхгүй)", o.discount === 8000, o);

      const b = await box(c, "t-cs-min-box", 50000);
      await coupon(c, "TCSMIN", "percent", 10, 100000);
      const p = await preview(c, "TCSMIN", 350000, [
        { variantId: s.variantId, qty: 1 },
        { variantId: b.variantId, qty: 1 },
      ], user);
      check("100,000₮ босго — 350,000₮ сагсанд хүрэхгүй", !p.valid && p.reason === "MIN_SUBTOTAL", p);
      const om = await order(c, [extraLine(s), extraLine(b)], {
        user,
        coupon: "TCSMIN",
      });
      check("захиалга 0₮ хасалттай үүснэ", om.discount === 0 && om.total === 350000, om);
      const u = await usage(c, "TCSMIN");
      check("босго хүрээгүй купон ашигласанд тооцогдохгүй", u.used === 0 && u.redemptions === 0, u);
    });

    await scenario(c, "6. Шинэ купон олгох босго — бүтэн сав тооцогдоно", async () => {
      await flag(c, "extras_shop", true);
      await flag(c, "coupon_sealed_exclusion", true);
      const user = await customerId(c);
      await c.query(
        `insert into settings (key, value) values ('coupons', $1::jsonb)
           on conflict (key) do update set value = excluded.value`,
        [
          JSON.stringify({
            tiers: [
              { enabled: true, minTotal: 300000, type: "percent", value: 10, validDays: 30, maxUsesPerUser: 1 },
            ],
          }),
        ],
      );
      const s = await sealed(c, "t-cs-reward", 300000);
      const o = await order(c, [extraLine(s)], { user });
      const code = await one<{ code: string | null }>(
        c,
        "select grant_reward_coupon($1) as code",
        [o.order_id],
      );
      check("300,000₮ бүтэн савны захиалга шагналын купон авна", !!code.code, code);
    });

    await scenario(c, "7. Цуцлалт / буцаалт — купон захиалгаар бүхэлдээ", async () => {
      await flag(c, "extras_shop", true);
      await flag(c, "coupon_sealed_exclusion", true);
      const user = await customerId(c);
      const s = await sealed(c, "t-cs-cancel-sealed", 300000);
      const b = await box(c, "t-cs-cancel-box", 50000);
      await coupon(c, "TCSCAN", "percent", 10);
      const o = await order(c, [extraLine(s), extraLine(b)], {
        user,
        coupon: "TCSCAN",
      });
      const cols = await one<{ n: number }>(
        c,
        `select count(*)::int n from information_schema.columns
          where table_name = 'order_items' and column_name ilike '%discount%'`,
      );
      check("order_items-д мөрийн купоны хасалт байхгүй (захиалгын түвшин)", cols.n === 0, cols);
      await c.query("select release_order_coupons($1)", [o.order_id]);
      const u = await usage(c, "TCSCAN");
      check("цуцлахад купон буцна", u.used === 0 && u.redemptions === 0, u);
      const after = await one<{ discount: number; subtotal: number }>(
        c,
        "select discount, subtotal from orders where id = $1",
        [o.order_id],
      );
      check("захиалгын хасалт дахин бодогдоогүй (5,000₮)", after.discount === 5000, after);
    });

    await scenario(c, "8. Клиентийн үнэд итгэхгүй", async () => {
      await flag(c, "extras_shop", true);
      await flag(c, "coupon_sealed_exclusion", true);
      const s = await sealed(c, "t-cs-trust", 300000);
      const ex = await one<{ r: { amount: number } }>(
        c,
        "select coupon_excluded_extras($1::jsonb) as r",
        [
          JSON.stringify([
            { extra_variant_id: s.variantId, qty: 2, unit_price: 1 },
            { extra_variant_id: "not-a-uuid", qty: 5 },
            "junk",
          ]),
        ],
      );
      check("сангийн үнээр (2 × 300,000), хог мөр алгасна", ex.r.amount === 600000, ex.r);
      const b = await box(c, "t-cs-trust-box", 50000);
      const mix = await one<{ r: { total: number; amount: number } }>(
        c,
        "select coupon_excluded_extras($1::jsonb) as r",
        [JSON.stringify([
          { extra_variant_id: s.variantId, qty: 1 },
          { extra_variant_id: b.variantId, qty: 2 },
        ])],
      );
      check("total = бүх мөр (300,000 + 2 × 50,000)", mix.r.total === 400000 && mix.r.amount === 300000, mix.r);
      await flag(c, "coupon_sealed_exclusion", false);
      const off = await one<{ r: { total: number; amount: number; variant_ids: string[] } }>(
        c,
        "select coupon_excluded_extras($1::jsonb) as r",
        [JSON.stringify([{ extra_variant_id: s.variantId, qty: 1 }])],
      );
      check("туг хаалттай: total хэвээр, хамрагдахгүй 0", off.r.total === 300000 && off.r.amount === 0 && off.r.variant_ids.length === 0, off.r);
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
