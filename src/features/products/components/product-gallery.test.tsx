import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { FeatureFlagsProvider } from "@/components/feature-flags";
import { ProductGallery } from "./product-gallery";

// Embla хэмжээ ажиглахад ResizeObserver хэрэглэдэг — jsdom-д байхгүй.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe("ProductGallery", () => {
  it("савны зургийг тайрахгүй, цагаан дэвсгэр дээр бүтнээр харуулна", () => {
    // Утасны слайд 4:5 — дөрвөлжин савны зургийг cover хоёр талаас нь тайрдаг.
    render(
      <ProductGallery
        name="Aventus"
        images={[
          { url: "https://x.test/a.webp", alt: "Packshot" },
          { url: "https://x.test/bottle.webp", alt: "Хар сав", contain: true },
        ]}
      />,
    );
    const [packshot] = screen.getAllByAltText("Packshot");
    const [bottle] = screen.getAllByAltText("Хар сав");
    expect(bottle).toHaveClass("object-contain", "bg-white");
    expect(bottle).not.toHaveClass("object-cover");
    // Бусад зураг хүрээгээ дүүргэсэн хэвээр.
    expect(packshot).toHaveClass("object-cover");
  });

  it("туг packshot_cutout нээлттэй үед үндсэн зургийг cutout-аар харуулна", () => {
    const images = [
      {
        url: "https://x.test/ai.webp",
        alt: "Packshot",
        cutoutUrl: "https://x.test/cutout.webp",
      },
      { url: "https://x.test/notes.webp", alt: "Нот" },
    ];
    const { unmount } = render(
      <ProductGallery name="Aventus" images={images} />,
    );
    expect(screen.getAllByAltText("Packshot")[0].getAttribute("src")).toContain(
      "ai.webp",
    );
    unmount();

    render(
      <FeatureFlagsProvider enabled={["packshot_cutout"]}>
        <ProductGallery name="Aventus" images={images} />
      </FeatureFlagsProvider>,
    );
    const [main] = screen.getAllByAltText("Packshot");
    expect(main.getAttribute("src")).toContain("cutout.webp");
    expect(main).toHaveClass("bg-packshot", "object-contain");
    // Cutout-гүй зураг (нот) хэвээр.
    expect(screen.getAllByAltText("Нот")[0]).toHaveClass("object-cover");
  });
});
