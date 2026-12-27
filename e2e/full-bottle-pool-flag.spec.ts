import { test, expect } from "@playwright/test";

/**
 * Бүтэн үнэртний сан (0243, туг `full_bottle_pool`) prod дээр хаалттай орно.
 * Хаалттай үед бичих route ямар ч биетэй 404 — санд юу ч бичигдэхгүй.
 */
test("/api/admin/full-bottles — туг хаалттай бол 404", async ({ request }) => {
  for (const data of [
    {},
    { action: "sync" },
    {
      action: "money",
      participantId: "00000000-0000-4000-8000-000000000000",
      kind: "deposit",
      amount: 1000,
    },
  ]) {
    const res = await request.post("/api/admin/full-bottles", { data });
    expect(res.status(), JSON.stringify(data)).toBe(404);
  }
});
