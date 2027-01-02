import { describe, expect, it } from "vitest";
import { offeringLabel } from "./labels";

describe("offeringLabel", () => {
  it("хэмжээг нэрний ард залгана", () => {
    expect(offeringLabel({ name: "Creed Aventus", sizeMl: 100 })).toBe(
      "Creed Aventus 100ml",
    );
  });
  it("нэрэнд хэмжээ байвал давтахгүй", () => {
    expect(
      offeringLabel({ name: "Absolu Aventus 100ml (лацтай)", sizeMl: 100 }),
    ).toBe("Absolu Aventus 100ml (лацтай)");
    expect(offeringLabel({ name: "Aventus 100 ML", sizeMl: 100 })).toBe(
      "Aventus 100 ML",
    );
  });
  it("хэмжээгүй бол нэр л", () => {
    expect(offeringLabel({ name: "Creed Aventus", sizeMl: null })).toBe(
      "Creed Aventus",
    );
  });
});
