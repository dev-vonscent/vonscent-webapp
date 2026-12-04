import { describe, expect, it } from "vitest";
import { isCutoutUrl, packshotUrl, thumbFitClass } from "./packshot";

const CUT =
  "https://x.supabase.co/storage/v1/object/public/product-images/products/a/cutout-0f1e.webp";
const OLD =
  "https://x.supabase.co/storage/v1/object/public/product-images/products/a/ai-0f1e.webp";

describe("packshot", () => {
  it("cutout URL-ийг замаас нь танина", () => {
    expect(isCutoutUrl(CUT)).toBe(true);
    expect(isCutoutUrl(`${CUT}?v=1`)).toBe(true);
    expect(isCutoutUrl(OLD)).toBe(false);
    expect(isCutoutUrl(null)).toBe(false);
    expect(thumbFitClass(CUT)).toContain("bg-packshot");
    expect(thumbFitClass(OLD)).toBe("object-cover");
  });

  it("туг нээлттэй, cutout байвал cutout", () => {
    const img = { url: OLD, cutoutUrl: CUT };
    expect(packshotUrl(img, true)).toBe(CUT);
    expect(packshotUrl(img, false)).toBe(OLD);
    expect(packshotUrl({ url: OLD, cutoutUrl: null }, true)).toBe(OLD);
    expect(packshotUrl(null, true)).toBeNull();
  });
});
