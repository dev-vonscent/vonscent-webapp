import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GiftCardSendButton } from "./gift-card-send";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const FUTURE = "2099-12-23T01:00:00Z";
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as {
      email: string;
      keepSchedule: boolean;
    };
    return new Response(
      JSON.stringify({
        ok: true,
        email: body.email,
        scheduled: body.keepSchedule ? FUTURE : null,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const sentBody = () =>
  JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
    email: string;
    keepSchedule: boolean;
  };

function renderScheduled() {
  render(
    <GiftCardSendButton
      cardId="c1"
      currentEmail="nomin@example.com"
      sent={false}
      scheduledFor={FUTURE}
      label="Илгээлтийн тохиргоо"
    />,
  );
}

describe("GiftCardSendButton — товлосон карт", () => {
  it("цонх нээхэд юу ч илгээхгүй, хоёр үйлдлийг ялгаж харуулна", async () => {
    renderScheduled();
    await userEvent.click(
      screen.getByRole("button", { name: "Илгээлтийн тохиргоо" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Илгээлтийн тохиргоо" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Зөвхөн хаягаа засах" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Одоо илгээх" })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("«Зөвхөн хаягаа засах» — хуваарь хэвээр (keepSchedule)", async () => {
    renderScheduled();
    await userEvent.click(
      screen.getByRole("button", { name: "Илгээлтийн тохиргоо" }),
    );
    const input = await screen.findByLabelText("Хүлээн авагчийн имэйл");
    await userEvent.clear(input);
    await userEvent.type(input, "nomin2@example.com");
    await userEvent.click(
      screen.getByRole("button", { name: "Зөвхөн хаягаа засах" }),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody()).toEqual({
      email: "nomin2@example.com",
      keepSchedule: true,
    });
  });

  it("Enter дарахад шууд илгээхгүй — хаягийг л засна", async () => {
    renderScheduled();
    await userEvent.click(
      screen.getByRole("button", { name: "Илгээлтийн тохиргоо" }),
    );
    const input = await screen.findByLabelText("Хүлээн авагчийн имэйл");
    await userEvent.type(input, "{Enter}");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody().keepSchedule).toBe(true);
  });

  it("«Одоо илгээх» — яг одоо илгээнэ", async () => {
    renderScheduled();
    await userEvent.click(
      screen.getByRole("button", { name: "Илгээлтийн тохиргоо" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Одоо илгээх" }),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody().keepSchedule).toBe(false);
  });
});
