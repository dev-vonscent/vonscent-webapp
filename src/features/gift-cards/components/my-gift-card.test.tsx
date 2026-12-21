import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MyGiftCard } from "../types";
import type { GiftSendStatus } from "../send-status";
import { MyGiftCardItem } from "./my-gift-card";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
// Мэндчилгээний фонт (`message-font.ts`) — vitest дээр next/font ажиллахгүй.
vi.mock("next/font/local", () => ({
  default: () => ({ className: "font-caveat", style: {} }),
}));

const card = (sendStatus: GiftSendStatus | null): MyGiftCard => ({
  id: "c1",
  role: "bought",
  status: "active",
  amount: 100000,
  recipientName: "Бат",
  message: "",
  fromName: "Тест",
  design: {
    id: "classic",
    title: "Үндсэн",
    heading: "Танд зориулав",
    defaultMessage: null,
    imageUrl: null,
    backImageUrl: null,
    bgColor: "#0E1B3B",
    textColor: "#FFFFFF",
    mutedColor: "#B8C0D6",
    accentColor: "#C9A86A",
    overlayColors: null,
  },
  code: "VON-ABCD-EFGH",
  token: "tok",
  recipientEmail: "bat@example.com",
  sendAt: null,
  sentAt: null,
  sendStatus,
  issuedAt: null,
  expiresAt: null,
  redeemedAt: null,
  points: null,
  orderId: "o1",
  createdAt: "2026-12-21T00:00:00Z",
});

const renderCard = (s: GiftSendStatus | null, over: Partial<MyGiftCard> = {}) =>
  render(
    <MyGiftCardItem
      card={{ ...card(s), ...over }}
      url="https://vonscent.mn/gift/tok"
    />,
  );

const panel = () => screen.getByRole("region", { name: "Имэйл илгээлт" });

describe("MyGiftCardItem — имэйлийн илгээлтийн төлөв", () => {
  it("амжилтгүй: тайлбар, «Дахин илгээх» үндсэн үйлдэл, «Ашиглаагүй» тусдаа", () => {
    renderCard({ kind: "failed" });
    const p = panel();
    expect(within(p).getByText("Имэйл илгээж чадсангүй")).toBeTruthy();
    expect(
      within(p).getByText("Хүлээн авагчийн хаягийг шалгана уу."),
    ).toBeTruthy();
    const resend = within(p).getByRole("button", { name: "Дахин илгээх" });
    expect(resend.className).toContain("bg-cta");
    expect(screen.queryByText(/илгээгдэнэ/)).toBeNull();
    // «Ашиглаагүй» нь картын төлөв — имэйлийн хэсгээс гадна.
    expect(within(p).queryByText("Ашиглаагүй")).toBeNull();
    expect(screen.getByText("Ашиглаагүй")).toBeTruthy();
    // Хаяг нэг л удаа.
    expect(screen.getAllByText("bat@example.com")).toHaveLength(1);
  });

  it("түр саатсан: «юу ч хийх шаардлагагүй», дахин илгээх намдуу хэвээр", () => {
    renderCard({ kind: "retrying" });
    const p = panel();
    expect(within(p).getByText("Имэйл илгээхэд түр саатлаа")).toBeTruthy();
    expect(
      within(p).getByText("Та одоохондоо юу ч хийх шаардлагагүй."),
    ).toBeTruthy();
    expect(screen.queryByText(/автоматаар|Удахгүй/)).toBeNull();
    const resend = within(p).getByRole("button", { name: "Дахин илгээх" });
    expect(resend.className).not.toContain("bg-cta");
  });

  it("товлосон: огноо УБ-ын цагаар, «Илгээлтийн тохиргоо»", () => {
    renderCard(
      { kind: "scheduled", at: "2026-12-23T01:00:00Z" },
      { sendAt: "2026-12-23T01:00:00Z" },
    );
    const p = panel();
    expect(within(p).getByText("Илгээлт товлосон")).toBeTruthy();
    expect(
      within(p).getByText(
        (_, el) =>
          el?.tagName === "P" && el.textContent === "12 сарын 23-ны 09:00",
      ),
    ).toBeTruthy();
    expect(
      within(p).getByRole("button", { name: "Илгээлтийн тохиргоо" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Имэйлээр илгээх" }),
    ).toBeNull();
  });

  it("илгээсэн: «Хүрсэн» гэж бичихгүй, дахин илгээх намдуу", () => {
    renderCard(
      { kind: "sent", at: "2026-12-21T01:00:00Z" },
      { sentAt: "2026-12-21T01:00:00Z" },
    );
    const p = panel();
    expect(within(p).getByText("Имэйл илгээсэн")).toBeTruthy();
    expect(screen.queryByText(/Хүрсэн/)).toBeNull();
    expect(
      within(p).getByRole("button", { name: "Дахин илгээх" }).className,
    ).not.toContain("bg-cta");
  });

  it.each([
    [{ kind: "sending" }, "Имэйл илгээж байна"],
    [{ kind: "unknown" }, "Илгээлтийн төлөв тодорхойгүй"],
    [null, "Илгээлтийн төлөв тодорхойгүй"],
  ] as const)("%o → %s", (status, text) => {
    renderCard(status);
    expect(within(panel()).getByText(text)).toBeTruthy();
  });

  it("хугацаа дууссан: имэйлийн хэсэг, үйлдэлгүй", () => {
    renderCard(
      { kind: "unknown" },
      {
        status: "expired",
        code: null,
        token: null,
      },
    );
    expect(screen.queryByRole("region", { name: "Имэйл илгээлт" })).toBeNull();
    expect(screen.getByText("Хугацаа дууссан — ашиглагдаагүй")).toBeTruthy();
  });

  it("хуваалцах, зураг татах — доор нь намдуу мөрөнд", () => {
    renderCard({ kind: "failed" });
    const share = screen.getByRole("button", {
      name: /Холбоос хуулах|Хуваалцах/,
    });
    const download = screen.getByRole("button", { name: /Зураг татах/ });
    expect(share.className).not.toContain("bg-cta");
    expect(download.className).not.toContain("bg-secondary");
    // Үндсэн «Дахин илгээх» нь эдгээрээс дээр (DOM дараалал).
    const resend = within(panel()).getByRole("button", {
      name: "Дахин илгээх",
    });
    expect(
      resend.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
