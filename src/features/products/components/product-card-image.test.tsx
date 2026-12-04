import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeatureFlagsProvider } from "@/components/feature-flags";
import type { FeatureFlag } from "@/lib/constants";
import type { ProductImage } from "@/lib/types";
import { ProductCardImage } from "./product-card-image";

const image: ProductImage = {
  url: "https://x.test/products/a/ai-1.webp",
  alt: "Aventus",
  cutoutUrl: "https://x.test/products/a/cutout-1.webp",
};

function renderWith(enabled: FeatureFlag[], img = image) {
  return render(
    <FeatureFlagsProvider enabled={enabled}>
      <ProductCardImage image={img} alt="Aventus" />
    </FeatureFlagsProvider>,
  );
}

describe("ProductCardImage (туг packshot_cutout)", () => {
  it("туг хаалттай үед cutout байсан ч хуучин зургийг харуулна", () => {
    const { container } = renderWith([]);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toContain("ai-1");
    expect(img.hasAttribute("data-cutout")).toBe(false);
  });

  it("туг нээлттэй, cutout байвал cutout-ыг фонтой харуулна", () => {
    const { container } = renderWith(["packshot_cutout"]);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toContain("cutout-1");
    expect(img.hasAttribute("data-cutout")).toBe(true);
    expect(container.querySelector(".bg-packshot")).not.toBeNull();
  });

  it("туг нээлттэй ч cutout байхгүй бол хуучин зураг", () => {
    const { container } = renderWith(["packshot_cutout"], {
      ...image,
      cutoutUrl: null,
    });
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toContain("ai-1");
    expect(container.querySelector(".bg-packshot")).toBeNull();
  });
});
