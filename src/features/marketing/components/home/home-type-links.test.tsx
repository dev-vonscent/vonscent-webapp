import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeTypeLinks } from "./home-type-links";

const flags = new Set<string>();
vi.mock("@/components/feature-flags", () => ({
  useFeatureFlag: (key: string) => flags.has(key),
}));

describe("HomeTypeLinks", () => {
  beforeEach(() => flags.clear());

  it("бүх туг хаалттай бол юу ч гаргахгүй", () => {
    const { container } = render(<HomeTypeLinks />);
    expect(container).toBeEmptyDOMElement();
  });

  it("зөвхөн бэлгийн карт нээлттэй бол хэвтээ мөрөөр холбоно", () => {
    flags.add("gift_cards");
    render(<HomeTypeLinks />);
    const link = screen.getByRole("link", { name: /Бэлгийн карт/ });
    expect(link).toHaveAttribute("href", "/gift-cards");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("хоёр туг нээлттэй бол 3 нүдтэй тор", () => {
    flags.add("gift_cards").add("extras_shop");
    render(<HomeTypeLinks />);
    expect(screen.getByRole("list")).toHaveClass("grid-cols-3");
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });
});
