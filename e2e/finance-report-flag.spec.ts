import { test, expect } from "@playwright/test";

/**
 * Санхүүгийн тайлан v2 (0218, туг `finance_report`) prod дээр хаалттай орно.
 * Хаалттай үед бичих route бүр 404 — санд юу ч бичигдэхгүй.
 */
test("/api/admin/finance/* — туг хаалттай бол 404", async ({ request }) => {
  const cases: [string, "post" | "patch" | "delete", unknown][] = [
    ["/api/admin/finance/expenses", "post", {}],
    ["/api/admin/finance/expenses/1", "delete", undefined],
    ["/api/admin/finance/materials/seal", "patch", { unitCost: 1 }],
    ["/api/admin/finance/materials/seal/purchase", "post", {}],
    ["/api/admin/finance/materials/seal/count", "post", { count: 1 }],
    ["/api/admin/finance/product-cost", "post", {}],
    ["/api/admin/finance/unit-cost", "patch", {}],
    [
      "/api/admin/orders/00000000-0000-0000-0000-000000000000/finance",
      "patch",
      { deliveryCost: 1 },
    ],
  ];
  for (const [url, method, data] of cases) {
    const res = await request[method](url, data === undefined ? {} : { data });
    expect(res.status(), url).toBe(404);
  }
});
