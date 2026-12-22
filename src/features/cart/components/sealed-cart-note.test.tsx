import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeatureFlagsProvider } from "@/components/feature-flags";
import { SealedCartNote } from "./sealed-cart-note";

const TEXT = /Бүтэн үнэртэнд купон үйлчлэхгүй/;
const all = () => true;

function renderNote(
  extras: { key: string; sealed?: boolean }[],
  {
    flag = true,
    isSelected = all,
    otherSelected = true,
  }: {
    flag?: boolean;
    isSelected?: (k: string) => boolean;
    otherSelected?: boolean;
  } = {},
) {
  return render(
    <FeatureFlagsProvider enabled={flag ? ["coupon_sealed_exclusion"] : []}>
      <SealedCartNote
        extras={extras}
        isSelected={isSelected}
        otherSelected={otherSelected}
      />
    </FeatureFlagsProvider>,
  );
}

describe("SealedCartNote", () => {
  it("explains how the coupon works when other items are in the cart", () => {
    renderNote([{ key: "a" }, { key: "b", sealed: true }]);
    expect(screen.getByRole("note")).toHaveTextContent(
      "Бүтэн үнэртэнд купон үйлчлэхгүй" +
        "Купоны хөнгөлөлт зөвхөн бусад бараанд тооцогдоно.",
    );
  });

  it("shows only the heading when the cart holds nothing but full bottles", () => {
    renderNote([{ key: "b", sealed: true }], { otherSelected: false });
    expect(screen.getByRole("note")).toHaveTextContent(
      /^Бүтэн үнэртэнд купон үйлчлэхгүй$/,
    );
  });

  it("stays quiet without a full bottle", () => {
    renderNote([{ key: "a" }, { key: "b", sealed: false }]);
    expect(screen.queryByText(TEXT)).toBeNull();
  });

  it("stays quiet when the full bottle is not selected for this order", () => {
    renderNote([{ key: "b", sealed: true }], { isSelected: (k) => k !== "b" });
    expect(screen.queryByText(TEXT)).toBeNull();
  });

  it("stays quiet while the flag is off", () => {
    renderNote([{ key: "b", sealed: true }], { flag: false });
    expect(screen.queryByText(TEXT)).toBeNull();
  });
});
