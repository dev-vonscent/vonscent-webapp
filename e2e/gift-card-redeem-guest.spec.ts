import { expect, test } from "@playwright/test";
import { Client } from "pg";

/**
 * Хүлээн авагчийн урсгал: зочин `/gift/[token]` → «Бүртгэлтэй юу? Нэвтрэх»
 * → нэвтэрнэ → ЯГ ТЭР картын хуудас руу буцна → V point-оо нэмнэ.
 *
 * Бодит сан хэрэгтэй (карт, redeem RPC) тул энгийн demo e2e-д алгасагдана.
 * Локал Supabase дээр ажиллуулах:
 *
 *   pnpm db:local start && pnpm db:migrate-local
 *   node scripts/dev.mjs --local --port 3200        # тусдаа терминалд
 *   E2E_DB_BASE_URL=http://localhost:3200 \
 *   E2E_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres \
 *   E2E_PHONE=99001144 E2E_PASSCODE=1234 \
 *     pnpm exec playwright test e2e/gift-card-redeem-guest.spec.ts
 *
 * `E2E_PHONE` — нууц кодтой бүртгэлтэй хэрэглэгч (хүлээн авагч). Картыг
 * өөр бүртгэлээр худалдаж авсан болгож (`place_gift_card_order` +
 * `mark_order_paid`) энд үүсгэнэ — өөрийн картаа ашиглах боломжгүй (0210).
 */
const BASE = process.env.E2E_DB_BASE_URL;
const DB = process.env.E2E_DATABASE_URL;
const PHONE = process.env.E2E_PHONE;
const PASSCODE = process.env.E2E_PASSCODE;

test.skip(
  !BASE || !DB || !PHONE || !PASSCODE,
  "E2E_DB_BASE_URL / E2E_DATABASE_URL / E2E_PHONE / E2E_PASSCODE шаардлагатай (бодит сан)",
);
test.use({ baseURL: BASE });

let token = "";
let amount = 0;

test.beforeAll(async () => {
  const c = new Client({ connectionString: DB });
  await c.connect();
  try {
    const { rows: me } = await c.query<{ id: string }>(
      "select id from profiles where phone = $1 limit 1",
      [PHONE],
    );
    expect(me[0], `${PHONE} бүртгэл санд байх ёстой`).toBeTruthy();
    const { rows: buyer } = await c.query<{ id: string }>(
      "select id from profiles where id <> $1 order by created_at limit 1",
      [me[0]!.id],
    );
    expect(buyer[0], "худалдан авагч болох өөр бүртгэл").toBeTruthy();
    await c.query(
      "update feature_flags set enabled = true where key = 'gift_cards'",
    );
    const { rows: placed } = await c.query<{ r: { order_id: string } }>(
      "select place_gift_card_order($1, $2::jsonb) as r",
      [
        buyer[0]!.id,
        JSON.stringify({
          amount: 100000,
          design_id: "classic",
          recipient_name: "E2E хүлээн авагч",
          message: "",
          from_name: "E2E",
          recipient_email: "e2e-recipient@example.com",
          contact_name: "E2E",
          contact_phone: "99000000",
        }),
      ],
    );
    await c.query("select mark_order_paid($1, null, 'mock')", [
      placed[0]!.r.order_id,
    ]);
    const { rows: card } = await c.query<{ token: string; amount: number }>(
      "select token, amount from gift_cards where order_id = $1",
      [placed[0]!.r.order_id],
    );
    token = card[0]!.token;
    amount = card[0]!.amount;
  } finally {
    await c.end();
  }
});

test("guest opens the card, signs in, lands back on it and redeems", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto(`/gift/${token}`);

  // Зочинд «Бэлгээ авах» (бүртгүүлэх) + «Нэвтрэх» — хоёулаа буцах замтай.
  const next = encodeURIComponent(`/gift/${token}`);
  await expect(page.getByRole("link", { name: "Бэлгээ авах" })).toHaveAttribute(
    "href",
    `/register?next=${next}`,
  );
  await page.getByRole("link", { name: "Нэвтрэх", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/login\\?next=${next}`));

  await page.getByLabel("Утасны дугаар").fill(PHONE!);
  // 4 оронтой код бөглөгдмөгц форм өөрөө илгээгдэнэ.
  await page.getByLabel("Нууц код").fill(PASSCODE!);

  // Нэвтэрсний дараа ЯГ ТЭР картын хуудас.
  await expect(page).toHaveURL(new RegExp(`/gift/${token}$`), {
    timeout: 60_000,
  });
  // Hydration дуусахаас өмнөх дарлага алга болно (ялангуяа `next dev`).
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("button", {
      name: `${amount.toLocaleString("mn-MN")} V point-оо дансандаа нэмэх`,
    })
    .click();

  await expect(
    page.getByText(
      `Таны дансанд ${amount.toLocaleString("mn-MN")} V point орлоо`,
    ),
  ).toBeVisible({ timeout: 30_000 });
  // Үндсэн алхам — үнэртэн сонгох; данс хоёрдогч.
  await expect(
    page.getByRole("link", { name: "Үнэртэн сонгох" }),
  ).toHaveAttribute("href", "/catalog");
  await expect(
    page.getByRole("link", { name: "V point-ийн дансаа харах" }),
  ).toHaveAttribute("href", "/account/loyalty");
});
