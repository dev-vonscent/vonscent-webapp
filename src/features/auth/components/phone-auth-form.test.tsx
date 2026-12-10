import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * WeSend → verify.mn fallback нь ДУГААР тутамд (туг `sms_otp`):
 * `provider_failed` / `unsupported_number` нь нэг дугаар, операторт хамаатай
 * тул хэрэглэгч дугаараа солибол дахин WeSend-ээс эхэлнэ.
 */

const verifyStart = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/feature-flags", () => ({
  useFeatureFlag: (key: string) => key === "sms_otp",
}));
vi.mock("@/lib/supabase/browser", () => ({ createClient: () => null }));
vi.mock("@/lib/toast", () => {
  const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() });
  return { toast };
});
vi.mock("@/features/auth/use-verify-mn", () => ({
  useVerifyMn: () => ({
    stage: "idle",
    session: null,
    secondsLeft: 0,
    error: null,
    start: verifyStart,
    reset: vi.fn(),
  }),
}));

import { PhoneAuthForm } from "./phone-auth-form";

const FAILING = "99000001";

beforeEach(() => {
  verifyStart.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      const { phone } = JSON.parse(String(init?.body ?? "{}")) as {
        phone?: string;
      };
      const body =
        phone === FAILING
          ? { error: "OTP_UNAVAILABLE", fallback: "verify_mn" }
          : { sessionId: "ver_1", expiresAt: "", resendAfterSec: 60 };
      return new Response(JSON.stringify(body), {
        status: phone === FAILING ? 503 : 200,
      });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("PhoneAuthForm — WeSend fallback", () => {
  it("falls back to verify.mn for the failing number only", async () => {
    const user = userEvent.setup();
    render(<PhoneAuthForm mode="register" />);

    await user.type(document.getElementById("name")!, "Тест");
    const phoneInput = screen.getByLabelText("Утасны дугаар");
    await user.type(phoneInput, FAILING);
    await user.click(screen.getByRole("button", { name: "Код авах" }));

    // WeSend татгалзав → verify.mn-ээр энэ дугаарт.
    expect(
      await screen.findByRole("button", { name: "Дугаар баталгаажуулах" }),
    ).toBeInTheDocument();
    expect(verifyStart).toHaveBeenCalledWith(FAILING, "register");

    // Дугаараа солибол дахин SMS код (WeSend).
    await user.clear(phoneInput);
    await user.type(phoneInput, "99112233");
    expect(screen.getByRole("button", { name: "Код авах" })).toBeInTheDocument();

    // Буцаад нөгөө дугаар руу — тэр нь verify.mn хэвээр.
    await user.clear(phoneInput);
    await user.type(phoneInput, FAILING);
    expect(
      screen.getByRole("button", { name: "Дугаар баталгаажуулах" }),
    ).toBeInTheDocument();
  });
});
