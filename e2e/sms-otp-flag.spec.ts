import { test, expect } from "@playwright/test";

/**
 * SMS код (WeSend, 0205, туг `sms_otp`) prod дээр хаалттай орно — E2E нь
 * prod-ын тугийн төлөвийг давтана (playwright.config.ts `DEMO_FEATURE_FLAGS`).
 * Хаалттай үед OTP route-ууд 404 (SMS илгээгдэхгүй, мөр бичигдэхгүй), бүртгэл
 * хуучин verify.mn урсгалаар (хэрэглэгч өөрөө SMS илгээдэг).
 */

for (const path of ["/api/auth/otp/send", "/api/auth/otp/check"]) {
  test(`${path} — туг хаалттай бол 404`, async ({ request }) => {
    const res = await request.post(path, {
      data: { phone: "99112233", intent: "register", sessionId: "x", code: "000000" },
    });
    expect(res.status()).toBe(404);
  });
}

test("/register — туг хаалттай бол verify.mn урсгал, OTP руу залгахгүй", async ({
  page,
}) => {
  const otpCalls: string[] = [];
  await page.route("**/api/auth/otp/**", (route) => {
    otpCalls.push(route.request().url());
    return route.fulfill({ status: 404, json: { error: "NOT_FOUND" } });
  });
  // Демо горимд сан байхгүй — verify.mn-ийн эхлэлийг барьж авна.
  const verifyStart = page.waitForRequest("**/api/auth/verify-mn/start");
  await page.route("**/api/auth/verify-mn/start", (route) =>
    route.fulfill({ status: 503, json: { error: "UNAVAILABLE" } }),
  );

  await page.goto("/register");
  await page.locator("#name").fill("Тест");
  await page.getByLabel("Утасны дугаар").fill("99112233");

  // Хуучин товч — «Код авах» (OTP) биш.
  await expect(page.getByRole("button", { name: "Код авах" })).toHaveCount(0);
  await page.getByRole("button", { name: "Дугаар баталгаажуулах" }).click();

  await verifyStart;
  expect(otpCalls).toEqual([]);
});
