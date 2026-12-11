import { test, expect } from "@playwright/test";

/**
 * Маркетинг SMS (WeSend харилцагч, 0214, туг `sms_marketing`) prod дээр хаалттай
 * орно. Хаалттай үед унтраалтын route 404 — санд бичихгүй, WeSend дуудахгүй.
 */
test("/api/account/sms-marketing — туг хаалттай бол 404", async ({ request }) => {
  expect((await request.get("/api/account/sms-marketing")).status()).toBe(404);
  const res = await request.patch("/api/account/sms-marketing", {
    data: { enabled: false },
  });
  expect(res.status()).toBe(404);
});
