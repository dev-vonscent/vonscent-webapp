import { describe, expect, it } from "vitest";
import {
  formatScheduledLong,
  giftSendStatus,
  maskEmail,
  type GiftSendFields,
} from "./send-status";

const NOW = Date.parse("2026-12-21T02:00:00Z");
const card = (over: Partial<GiftSendFields> = {}): GiftSendFields => ({
  recipient_email: "sara@gmail.com",
  send_at: null,
  sent_at: null,
  status: "active",
  send_count: 0,
  last_send_error: null,
  ...over,
});
const kind = (c: GiftSendFields) => giftSendStatus(c, 5, NOW).kind;

describe("giftSendStatus — зөвхөн сангаас найдвартай ялгах үед", () => {
  it("хугацаа нь болсон, хараахан оролдоогүй — «илгээж байна» биш, саармаг", () => {
    expect(kind(card())).toBe("unknown");
  });
  it("15 минутаас хуучин эзэмшил (function тасарсан) — саармаг", () => {
    expect(kind(card({ sent_at: "2026-12-21T01:40:00Z" }))).toBe("unknown");
  });
  it("анхны оролдлогын эзэмшил (sent_at тавьсан, send_count 0) = илгээж байна", () => {
    expect(kind(card({ sent_at: "2026-12-21T01:59:59Z" }))).toBe("sending");
  });
  it("амжилттай: send_count > 0, алдаагүй", () => {
    expect(kind(card({ sent_at: "2026-12-21T01:00:00Z", send_count: 1 }))).toBe(
      "sent",
    );
  });
  it("ирээдүйд товлосон", () => {
    expect(kind(card({ send_at: "2026-12-22T01:00:00Z" }))).toBe("scheduled");
  });
  it("бүтэлгүйтсэн, оролдлого үлдсэн = автоматаар дахин оролдоно", () => {
    expect(kind(card({ send_count: 2, last_send_error: "SEND_FAILED" }))).toBe(
      "retrying",
    );
  });
  it("автомат оролдлого дууссан", () => {
    expect(kind(card({ send_count: 5, last_send_error: "SEND_FAILED" }))).toBe(
      "failed",
    );
  });
  it("алдааны дараах эзэмшил (дахин оролдлого эсвэл гараар алдсан) — таамаглахгүй", () => {
    expect(
      kind(
        card({
          sent_at: "2026-12-21T01:00:00Z",
          send_count: 2,
          last_send_error: "SEND_FAILED",
        }),
      ),
    ).toBe("unknown");
  });
  it("хүчингүй/хугацаа дууссан карт — саармаг", () => {
    expect(kind(card({ status: "void" }))).toBe("unknown");
    expect(kind(card({ status: "expired" }))).toBe("unknown");
  });
});

describe("maskEmail", () => {
  it("эхний үсэг + домэйн", () => {
    expect(maskEmail("sara@gmail.com")).toBe("s***@gmail.com");
    expect(maskEmail("bad")).toBe("***");
  });
});

describe("formatScheduledLong", () => {
  it("УБ-ын цагаар, өдрийн тийн нөхцөлтэй", () => {
    expect(formatScheduledLong("2026-12-23T01:00:00Z")).toBe(
      "12 сарын 23-ны 09:00",
    );
    expect(formatScheduledLong("2026-12-24T01:00:00Z")).toBe(
      "12 сарын 24-ний 09:00",
    );
    // UTC-ийн өмнөх өдөр 17:00 = УБ-ын дараа өдрийн 01:00.
    expect(formatScheduledLong("2026-12-31T17:00:00Z")).toBe(
      "1 сарын 1-ний 01:00",
    );
  });
});
