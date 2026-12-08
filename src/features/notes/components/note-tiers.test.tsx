import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { NoteTiers } from "./note-tiers";

const tiers = (top: string[], heart: string[], base: string[]) => [
  { label: "Дээд нот", notes: top },
  { label: "Зүрх нот", notes: heart },
  { label: "Суурь нот", notes: base },
];

describe("NoteTiers", () => {
  it("олон давхаргатай бол гарчигтай", () => {
    render(<NoteTiers images={{}} tiers={tiers(["Бергамот"], [], ["Амбра"])} />);
    expect(screen.getByText("Дээд нот")).toBeTruthy();
    expect(screen.getByText("Суурь нот")).toBeTruthy();
    expect(screen.queryByText("Зүрх нот")).toBeNull();
  });

  it("ганц давхаргатай бол гарчиггүй (давхаргагүй жагсаалт)", () => {
    render(
      <NoteTiers images={{}} tiers={tiers([], ["Мандарин", "Амбра"], [])} />,
    );
    expect(screen.queryByText("Зүрх нот")).toBeNull();
    expect(screen.getByText("Мандарин")).toBeTruthy();
    expect(screen.getByText("Амбра")).toBeTruthy();
  });
});
