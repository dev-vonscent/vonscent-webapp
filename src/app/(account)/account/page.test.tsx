import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

let resolveUser: (v: unknown) => void = () => undefined;
const fetchMock = vi.fn();

vi.mock("@/lib/env", async (orig) => ({
  ...(await orig<typeof import("@/lib/env")>()),
  isSupabaseConfigured: true,
}));
vi.mock("@/components/feature-flags", () => ({
  useFeatureFlag: (key: string) => key === "lucky_wheel",
}));
vi.mock("@/lib/supabase/browser", () => ({
  createClient: () => ({
    auth: { getUser: () => new Promise((r) => (resolveUser = r)) },
    from: (table: string) => {
      const result = Promise.resolve(
        table === "profiles"
          ? { data: { full_name: "Туяа", loyalty_points: 1500 } }
          : { count: 7 },
      );
      const q = Object.assign(result, {
        select: () => q,
        eq: () => q,
        or: () => q,
        maybeSingle: () => q,
      });
      return q;
    },
  }),
}));
vi.mock("@/features/account/components/use-sign-out-confirm", () => ({
  useSignOutConfirm: () => [vi.fn(), null],
}));
vi.mock("@/features/account/components/address-book", () => ({
  AddressBook: () => null,
}));
vi.mock("@/features/account/components/passcode-dialog", () => ({
  PasscodeDialog: () => null,
}));
vi.mock("@/features/account/components/profile-edit-dialog", () => ({
  ProfileEditDialog: () => null,
}));
vi.mock("@/components/shared/theme-switcher", () => ({
  ThemeSwitcher: () => null,
}));

const { default: ProfilePage } = await import("./page");

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockReturnValue(new Promise(() => undefined));
  vi.stubGlobal("fetch", fetchMock);
});

describe("ProfilePage", () => {
  it("профайл ачаалагдаагүй байхад жагсаалт, хүсэлтүүд хүлээхгүй", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProfilePage />
      </QueryClientProvider>,
    );
    const rows = () =>
      ["Азын хүрд", "Миний купон", "Нууц код солих"].map((name) =>
        screen.getByText(name),
      );
    expect(rows()).toHaveLength(3);
    // Буруу утга (0, «vonscent гишүүн») түр харагдахгүй.
    expect(screen.queryByText("vonscent гишүүн")).toBeNull();
    const urls = fetchMock.mock.calls.map(([u]) => u);
    expect(urls).toEqual(
      expect.arrayContaining(["/api/lucky-wheel", "/api/account/coupons"]),
    );

    await act(async () =>
      resolveUser({
        data: { user: { id: "u1", email: "99001144@phone.vonscent.mn" } },
      }),
    );
    expect(await screen.findByText("Туяа")).toBeInTheDocument();
    expect(screen.getByText("1,500")).toBeInTheDocument();
    expect(rows()).toHaveLength(3);
  });
});
