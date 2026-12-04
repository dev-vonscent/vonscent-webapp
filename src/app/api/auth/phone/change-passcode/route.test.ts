import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Нууц код солих — SMS кодын хувилбар (туг `sms_otp`):
 * - `{ sessionId, next }` туг хаалттай бол 404;
 * - сесс нь ЭНЭ хэрэглэгчийн утас + change_passcode intent-ээр claim хийгдэнэ;
 * - хуучин `{ current, next }` зам хэвээр ажиллана.
 */

let flagOn = true;
let consumeOk = true;
let signInError: unknown = null;
const consume = vi.fn();
const updateUserById = vi.fn(async () => ({ error: null }));

vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: async () => flagOn,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: "u1", email: "99112233@phone.vonscent.mn" } },
      }),
      signInWithPassword: async () => ({ error: signInError }),
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ auth: { admin: { updateUserById } } }),
}));
vi.mock("@/lib/auth/phone", () => ({
  PASSCODE_RE: /^\d{4}$/u,
  checkLoginAttempts: async () => ({ ok: true }),
  clearLoginAttempts: async () => {},
  recordFailedLogin: async () => 4,
  derivePassword: (p: string) => `pw-${p}`,
  phoneEmail: (p: string) => `${p}@phone.vonscent.mn`,
  isPhoneEmail: () => true,
  consumeVerifiedSession: async (...a: unknown[]) => {
    consume(...a);
    return consumeOk
      ? { ok: true, phone: "99112233", userId: "u1" }
      : { ok: false, error: "NOT_VERIFIED" };
  },
}));

const { POST } = await import("./route");
const call = (body: unknown) =>
  POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  flagOn = true;
  consumeOk = true;
  signInError = null;
  consume.mockReset();
  updateUserById.mockClear();
});

describe("change-passcode via SMS code", () => {
  it("claims the session for this user's phone + intent", async () => {
    const res = await call({ sessionId: "ver_1", next: "4321" });
    expect(res.status).toBe(200);
    expect(consume).toHaveBeenCalledWith("ver_1", {
      intent: "change_passcode",
      phone: "99112233",
    });
    expect(updateUserById).toHaveBeenCalledWith("u1", { password: "pw-4321" });
  });

  it("404s the session variant while the flag is off", async () => {
    flagOn = false;
    expect((await call({ sessionId: "ver_1", next: "4321" })).status).toBe(404);
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("refuses an unverified / foreign session", async () => {
    consumeOk = false;
    expect((await call({ sessionId: "ver_1", next: "4321" })).status).toBe(400);
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("keeps the current-passcode path", async () => {
    flagOn = false;
    expect((await call({ current: "1234", next: "4321" })).status).toBe(200);
    expect(consume).not.toHaveBeenCalled();
    signInError = { message: "bad" };
    expect((await call({ current: "0000", next: "4321" })).status).toBe(401);
  });
});
