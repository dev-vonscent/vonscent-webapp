import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ShopExtraDetail, ShopExtraVariant } from "../types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/toast", () => ({ toast: vi.fn() }));

import { ExtraPurchase } from "./extra-purchase";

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
