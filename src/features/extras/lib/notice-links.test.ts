import { describe, expect, it } from "vitest";
import { type NoticeChannel, splitNotice } from "./notice-links";

const ALL = new Set<NoticeChannel>(["facebook", "instagram", "phone", "chat"]);
const SYRINGE =
  "Захиалахаасаа өмнө аль үнэртэй усанд хэрэглэхээ Facebook, Instagram, утас эсвэл сайтын чатаар лавлана уу.";

describe("splitNotice", () => {
  it("суваг бүрийг холбоос болгож, текстийг бүтнээр нь хадгална", () => {
    const parts = splitNotice(SYRINGE, ALL);
    expect(parts.map((p) => p.text).join("")).toBe(SYRINGE);
    expect(
      parts.flatMap((p) => (p.kind === "link" ? [p.channel] : [])),
    ).toEqual(["facebook", "instagram", "phone", "chat"]);
    expect(parts.at(-2)).toEqual({
      kind: "link",
      channel: "chat",
      text: "сайтын чатаар",
    });
  });

  it("байхгүй суваг, «утасны» гэх мэт үгийг хөндөхгүй", () => {
    const parts = splitNotice(SYRINGE, new Set(["facebook"]));
    expect(parts.filter((p) => p.kind === "link")).toHaveLength(1);
    expect(
      splitNotice("Утасны дугаараа шалгана уу", ALL).every(
        (p) => p.kind === "text",
      ),
    ).toBe(true);
  });

  it("сувгийн нэргүй текст хэвээр", () => {
    expect(splitNotice("Энгийн текст.", ALL)).toEqual([
      { kind: "text", text: "Энгийн текст." },
    ]);
  });
});
