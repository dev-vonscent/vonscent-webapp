import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ShopExtraDetail, ShopExtraVariant } from "../types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/toast", () => ({ toast: vi.fn() }));

import { ExtraPurchase } from "./extra-purchase";
import { FeatureFlagsProvider } from "@/components/feature-flags";

function variant(over: Partial<ShopExtraVariant>): ShopExtraVariant {
  return {
    id: "v",
    label: "",
    price: 5000,
    available: 10,
    sizeNote: null,
    imageUrl: null,
    vialStyle: null,
    vialMl: null,
    ...over,
  };
}

function extra(
  mode: ShopExtraDetail["card"]["mode"],
  variants: ShopExtraVariant[],
): ShopExtraDetail {
  return {
    card: {
      id: "e1",
      slug: "e1",
      name: "Сав",
      categoryName: "Сав",
      categorySlug: "vials",
      mode,
      image: null,
      fromPrice: 5000,
      soldOut: false,
      leftover: null,
      perfume: null,
      bottleMl: null,
      stock: null,
      notice: "",
      requiresConsent: false,
    },
    description: "",
    images: [],
    variants,
    condition: { capMissing: false, scratched: false, boxed: false },
    productSlug: null,
    productId: null,
    perfume: null,
    scent: null,
    updatedAt: "2026-12-01T00:00:00Z",
  };
}

const buyButton = () =>
  screen.getByRole("button", { name: /^(Шууд захиалах|Дууссан)$/ });

describe("ExtraPurchase — дууссан хувилбар (нэг стандарт «Дууссан»)", () => {
  it("энгийн сонголт: дууссан нь сонгогдож үнэ харагдана, товч идэвхгүй", async () => {
    render(
      <ExtraPurchase
        buyBar={false}
        extra={extra("local_quantity", [
          variant({ id: "a", label: "5ml", price: 3000 }),
          variant({ id: "b", label: "10ml", price: 7000, available: 0 }),
        ])}
      />,
    );
    // Анхдагч нь зарагдаж буй хувилбар.
    expect(buyButton().textContent).toBe("Шууд захиалах");

    const out = screen.getByRole("button", { name: "10ml — Дууссан" });
    expect((out as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(out);
    expect(out.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("7,000₮")).toBeTruthy();
    expect(buyButton().textContent).toBe("Дууссан");
    expect((buyButton() as HTMLButtonElement).disabled).toBe(true);
    const cart = screen.getByRole("button", { name: /Сагсанд нэмэх/ });
    expect((cart as HTMLButtonElement).disabled).toBe(true);
  });

  it("грамын сав: түр хаасан (0 үлдэгдэл) өнгө сонгогдоно, товч идэвхгүй", async () => {
    render(
      <ExtraPurchase
        buyBar={false}
        extra={extra("shared_vial", [
          variant({ id: "b5", vialStyle: "black", vialMl: 5, price: 2000 }),
          variant({
            id: "s5",
            vialStyle: "silver",
            vialMl: 5,
            price: 2500,
            available: 0,
          }),
        ])}
      />,
    );
    const silver = screen.getByRole("button", { name: /— Дууссан$/ });
    expect((silver as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(silver);
    expect(silver.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("2,500₮")).toBeTruthy();
    expect((buyButton() as HTMLButtonElement).disabled).toBe(true);
  });
});

// 0238: бүтэн (лацтай) үнэртэнд купон үйлчлэхгүй — барааны хуудсанд хэлнэ.
describe("ExtraPurchase — купоны тэмдэглэгээ", () => {
  const NOTE = "Энэ бараанд купон үйлчлэхгүй";
  function bottled(mode: ShopExtraDetail["card"]["mode"]) {
    const e = extra(mode, [variant({ id: "a", price: 300000 })]);
    return { ...e, card: { ...e.card, categorySlug: "bottled" } };
  }
  function renderWith(
    detail: ShopExtraDetail,
    { flag = true, couponNote = true } = {},
  ) {
    return render(
      <FeatureFlagsProvider
        enabled={flag ? ["coupon_sealed_exclusion"] : []}
      >
        <ExtraPurchase
          buyBar={false}
          couponNote={couponNote}
          extra={detail}
        />
      </FeatureFlagsProvider>,
    );
  }

  it("бүтэн үнэртний хуудсанд үнийн дор гарна", () => {
    renderWith(bottled("local_quantity"));
    expect(screen.getByText(NOTE)).toBeTruthy();
  });

  it("үлдэгдэлтэй шил, бусад бараанд гарахгүй", () => {
    renderWith(bottled("leftover_liquid"));
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it("туг хаалттай эсвэл хуудас биш (сагслах цонх) үед гарахгүй", () => {
    const { unmount } = renderWith(bottled("local_quantity"), { flag: false });
    expect(screen.queryByText(NOTE)).toBeNull();
    unmount();
    renderWith(bottled("local_quantity"), { couponNote: false });
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
