import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => null }));
vi.mock("@/lib/email", () => ({
  renderEmail: vi.fn(),
  sendEmail: vi.fn(),
  STORE_INBOX: "store@example.com",
}));
vi.mock("@/lib/notify/telegram", () => ({
  notifyAdmin: vi.fn(),
  tgEscape: (s: string) => s,
}));

const { retryDue } = await import("./email");

const at = (iso: string) => new Date(iso).getTime();
const card = (send_count: number, updated_at: string) => ({
  send_count,
  updated_at,
});

describe("retryDue — 09:00-ийн товлосон илгээлт унавал", () => {
  it("анхны оролдлого шууд", () => {
    expect(
      retryDue(card(0, "2026-12-21T01:00:00Z"), at("2026-12-21T01:00:00Z")),
    ).toBe(true);
  });

  it("1 удаа унасан: ~15 минутын дараа (09:15-ийн cron)", () => {
    const c = card(1, "2026-12-21T01:00:05Z"); // 09:00:05 УБ
    expect(retryDue(c, at("2026-12-21T01:10:00Z"))).toBe(false);
    expect(retryDue(c, at("2026-12-21T01:15:00Z"))).toBe(true);
  });

  it("2 удаа: 30 мин, 3 удаа: 60 мин, 4 удаа: 120 мин — 10:00-аар тасрахгүй", () => {
    expect(
      retryDue(card(2, "2026-12-21T01:15:00Z"), at("2026-12-21T01:30:00Z")),
    ).toBe(false);
    expect(
      retryDue(card(2, "2026-12-21T01:15:00Z"), at("2026-12-21T01:45:00Z")),
    ).toBe(true);
    expect(
      retryDue(card(3, "2026-12-21T01:45:00Z"), at("2026-12-21T02:00:00Z")),
    ).toBe(false);
    expect(
      retryDue(card(3, "2026-12-21T01:45:00Z"), at("2026-12-21T03:00:00Z")),
    ).toBe(true);
    expect(
      retryDue(card(4, "2026-12-21T03:00:00Z"), at("2026-12-21T04:00:00Z")),
    ).toBe(false);
    expect(
      retryDue(card(4, "2026-12-21T03:00:00Z"), at("2026-12-21T05:00:00Z")),
    ).toBe(true);
  });
});
