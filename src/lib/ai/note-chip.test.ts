import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { buildNoteGridPrompt, noteSubject, sliceNoteGrid } from "./note-chip";

describe("noteSubject", () => {
  it("prefers the admin visual, then the abstract default, then the English name", () => {
    expect(noteSubject({ name_en: "Musk", visual: "white silk" })).toBe("white silk");
    expect(noteSubject({ name_en: "Musk", visual: "" })).toBe("soft fluffy white cotton fibers");
    expect(noteSubject({ name_en: "Bergamot", visual: "" })).toBe("Bergamot");
    expect(noteSubject({ name_en: "", visual: "" })).toBe("");
  });
});

describe("buildNoteGridPrompt", () => {
  it("numbers each cell by row and column", () => {
    const p = buildNoteGridPrompt(["a", "b", "c", "d"]);
    expect(p).toContain("Cell 1 (row 1, column 1): a");
    expect(p).toContain("Cell 4 (row 2, column 1): d");
  });
});

describe("sliceNoteGrid", () => {
  it("cuts a 3x3 grid with white gutters into square cells of the right colour", async () => {
    const colors = ["#f00", "#0f0", "#00f", "#ff0", "#0ff", "#f0f", "#800", "#080", "#008"];
    const cell = 330;
    const gutter = 17;
    const composites = await Promise.all(
      colors.map(async (c, i) => ({
        input: await sharp({
          create: { width: cell, height: cell, channels: 3, background: c },
        })
          .png()
          .toBuffer(),
        left: (i % 3) * (cell + gutter),
        top: Math.floor(i / 3) * (cell + gutter),
      })),
    );
    const grid = await sharp({
      create: { width: 1024, height: 1024, channels: 3, background: "#fff" },
    })
      .composite(composites)
      .png()
      .toBuffer();

    const out = await sliceNoteGrid(grid, 9);
    expect(out).toHaveLength(9);
    for (let i = 0; i < 9; i++) {
      const { width, height } = await sharp(out[i]).metadata();
      expect([width, height]).toEqual([320, 320]);
      const { dominant } = await sharp(out[i]).stats();
      const want = await sharp({
        create: { width: 1, height: 1, channels: 3, background: colors[i] },
      }).stats();
      // No white gutter left in the cell: its dominant colour is the cell's.
      expect(dominant).toEqual(want.dominant);
    }
  });
});

describe("buildNotePrompt", () => {
  it("нэг орцыг дөрвөлжин, төвд нь зуруулна", async () => {
    const { buildNotePrompt } = await import("@/lib/notes/prompt");
    const p = buildNotePrompt("Bergamot");
    expect(p).toContain("Bergamot");
    expect(p).toMatch(/square/i);
    expect(p).toMatch(/no text/i);
    expect(p).not.toMatch(/grid/i);
  });
});
