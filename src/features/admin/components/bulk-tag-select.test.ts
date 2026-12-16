import { describe, expect, it } from "vitest";
import type { CustomTagOption } from "@/features/taxonomy/api";
import { matchTagNames, splitTagNames } from "./bulk-tag-select";

const pool: CustomTagOption[] = [
  { id: "1", slug: "modon", name: "Модон" },
  { id: "2", slug: "amtlag", name: "Амтлаг" },
  { id: "3", slug: "uvliin-oroi", name: "Өвлийн орой" },
];

describe("splitTagNames", () => {
  it("splits on commas, semicolons and newlines", () => {
    expect(splitTagNames(" Модон, Амтлаг ;Өвлийн орой\n,, ")).toEqual([
      "Модон",
      "Амтлаг",
      "Өвлийн орой",
    ]);
  });
});

describe("matchTagNames", () => {
  it("matches case- and space-insensitively, dedupes, reports missing", () => {
    const { found, missing } = matchTagNames(
      ["модон", "МОДОН", "Өвлийн   орой", "Цэцгэн", "цэцгэн"],
      pool,
    );
    expect(found.map((t) => t.slug)).toEqual(["modon", "uvliin-oroi"]);
    expect(missing).toEqual(["Цэцгэн"]);
  });
});
