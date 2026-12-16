import { test, expect } from "@playwright/test";

/**
 * Бэлгийн боолтын сонголт (0225–0226, туг `packaging_options`) prod дээр
 * хаалттай орно — E2E нь prod-ын тугийн төлөвийг давтана
 * (playwright.config.ts `DEMO_FEATURE_FLAGS`). Хаалттай үед checkout-ийн
 * сонголтын API, админы хуудас, админы API бүгд 404.
 */

test("/api/packaging-options — туг хаалттай бол 404", async ({ request }) => {
  expect((await request.get("/api/packaging-options")).status()).toBe(404);
});

test("/api/admin/packaging/* — туг хаалттай бол 404", async ({ request }) => {
  const res = await request.post("/api/admin/packaging/options", {
    data: { name: "x", price: 0, unitCost: 0 },
  });
  expect(res.status()).toBe(404);
});

test("/admin/packaging — туг хаалттай бол 404", async ({ page }) => {
  await page.goto("/admin/packaging");
  await expect(
    page.getByRole("heading", { name: "Ийм бичлэг олдсонгүй" }),
  ).toBeVisible();
});
