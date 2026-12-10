import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DeliveryText, ReturnsText } from "./delivery-returns-text";

describe("«Хүргэлт» / «Буцаалт» (task 5, 2026-12 тоочсон хэлбэр)", () => {
  it("хүргэлт нь тоочсон жагсаалт — буцаалтын нөхцөлгүй", () => {
    const { container } = render(<DeliveryText />);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    const t = container.textContent ?? "";
    expect(t).toContain("Орон нутгийн хаяг");
    expect(t).not.toContain("буцаалт");
  });

  it("буцаалт нь тоочсон жагсаалт — хүргэлтийн хуваарьгүй", () => {
    const { container } = render(<ReturnsText />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    const t = container.textContent ?? "";
    expect(t).toContain("буцаалт хийх боломжгүй");
    expect(t).not.toContain("хүргэгдэнэ");
  });
});
