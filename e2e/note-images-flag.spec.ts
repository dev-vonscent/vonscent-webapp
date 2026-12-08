import { test, expect } from "@playwright/test";

/**
 * Нотын зураг (0208, туг `note_images`) prod дээр хаалттай орно — E2E нь
 * prod-ын тугийн төлөвийг давтана (playwright.config.ts `DEMO_FEATURE_FLAGS`).
 * Хаалттай үед админы хуудас 404, барааны хуудас хуучин текст нотоор.
 */

test("/admin/notes — note_images хаалттай бол 404", async ({ page }) => {
  await page.goto("/admin/notes");
  await expect(
    page.getByRole("heading", { name: "Ийм бичлэг олдсонгүй" }),
  ).toBeVisible();
});

test("барааны хуудас — туг хаалттай бол нот текстээр (chip-гүй)", async ({
  page,
}) => {
  // Seed (features/products/seed.ts): dior-sauvage-edp — дээд нот «Бергамот, Чинжүү».
  await page.goto("/products/dior-sauvage-edp");
  await expect(
    page.getByRole("heading", { name: "Үнэрийн нот", exact: true }),
  ).toBeVisible();
  // Хуучин багана: «Дээд» гарчиг, нотууд таслалаар нэг мөрөнд.
  await expect(page.getByText("Бергамот, Чинжүү")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Дээд нот" })).toHaveCount(0);
});
