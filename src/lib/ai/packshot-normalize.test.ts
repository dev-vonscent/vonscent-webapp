import { describe, expect, it } from "vitest";
import sharp from "sharp";
import {
  PACKSHOT_BASELINE,
  PACKSHOT_BOX,
  PACKSHOT_CANVAS,
  PACKSHOT_BG,
  PackshotError,
  alphaBounds,
  assertCutout,
  flattenPackshot,
  normalizePackshot,
} from "./packshot-normalize";

/** Тунгалаг фон дээр `rect` хэмжээтэй тод тэгш өнцөгт («сав»). */
async function cutout(
  w: number,
  h: number,
  rect: { left: number; top: number; width: number; height: number },
): Promise<Buffer> {
  const bottle = await sharp({
    create: {
      width: rect.width,
      height: rect.height,
      channels: 4,
      background: { r: 200, g: 40, b: 120, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  return sharp({
    create: {
      width: w,
      height: h,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: bottle, left: rect.left, top: rect.top }])
    .png()
    .toBuffer();
}

describe("normalizePackshot", () => {
  it("өндөр савыг өндрөөр нь хязгаарлаж, ёроолыг шугамд тавина", async () => {
    const input = await cutout(800, 800, {
      left: 300,
      top: 100,
      width: 100,
      height: 500,
    });
    const { webp, placed } = await normalizePackshot(input);

    const meta = await sharp(webp).metadata();
    expect(meta.width).toBe(PACKSHOT_CANVAS.width);
    expect(meta.height).toBe(PACKSHOT_CANVAS.height);
    expect(meta.hasAlpha).toBe(true);

    expect(placed.height).toBe(
      Math.round(PACKSHOT_CANVAS.height * PACKSHOT_BOX.height),
    );
    expect(placed.top + placed.height).toBe(
      Math.round(PACKSHOT_CANVAS.height * PACKSHOT_BASELINE),
    );
    // Хэвтээ голлосон.
    expect(
      Math.abs(placed.left * 2 + placed.width - PACKSHOT_CANVAS.width),
    ).toBeLessThanOrEqual(1);
  });

  it("өргөн савыг өргөнөөр нь хязгаарлана", async () => {
    const input = await cutout(1000, 600, {
      left: 50,
      top: 200,
      width: 900,
      height: 200,
    });
    const { placed } = await normalizePackshot(input);
    expect(placed.width).toBe(
      Math.round(PACKSHOT_CANVAS.width * PACKSHOT_BOX.width),
    );
    expect(placed.height).toBeLessThan(
      PACKSHOT_CANVAS.height * PACKSHOT_BOX.height,
    );
    expect(placed.top + placed.height).toBe(
      Math.round(PACKSHOT_CANVAS.height * PACKSHOT_BASELINE),
    );
  });

  it("эх зургийн хэмжээ, байрлалаас үл хамааран ижил үр дүн", async () => {
    const small = await normalizePackshot(
      await cutout(400, 400, { left: 10, top: 10, width: 50, height: 250 }),
    );
    const big = await normalizePackshot(
      await cutout(1500, 1500, {
        left: 900,
        top: 600,
        width: 150,
        height: 750,
      }),
    );
    expect(small.placed).toEqual(big.placed);
  });

  it("гаралтын фон тунгалаг, сав нь bbox-доо тод", async () => {
    const { webp, placed } = await normalizePackshot(
      await cutout(600, 600, { left: 200, top: 100, width: 120, height: 400 }),
    );
    const b = await alphaBounds(webp);
    expect(b).not.toBeNull();
    expect(b!.hasTransparency).toBe(true);
    // webp-ийн шахалтаас ±2px.
    expect(Math.abs(b!.top - placed.top)).toBeLessThanOrEqual(2);
    expect(
      Math.abs(b!.top + b!.height - (placed.top + placed.height)),
    ).toBeLessThanOrEqual(2);
  });

  it("бүхэлдээ тунгалаг зурагт алдаа", async () => {
    const empty = await sharp({
      create: {
        width: 50,
        height: 50,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    await expect(normalizePackshot(empty)).rejects.toBeInstanceOf(
      PackshotError,
    );
  });
});

describe("assertCutout", () => {
  it("тунгалаг фонтой, ирмэгт тулаагүй савыг зөвшөөрнө", async () => {
    await expect(
      assertCutout(
        await cutout(400, 400, { left: 100, top: 50, width: 100, height: 300 }),
      ),
    ).resolves.toBeUndefined();
  });

  it("alpha-гүй (бүтэн фонтой) зургийг татгалзана", async () => {
    const opaque = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 230, g: 229, b: 226 },
      },
    })
      .png()
      .toBuffer();
    await expect(assertCutout(opaque)).rejects.toThrow(/тунгалаг фон алга/);
  });

  it("ирмэгт тулсан савыг татгалзана", async () => {
    await expect(
      assertCutout(
        await cutout(400, 400, { left: 100, top: 0, width: 100, height: 300 }),
      ),
    ).rejects.toThrow(/ирмэгт/);
  });
});

describe("flattenPackshot", () => {
  it("фонд PACKSHOT_BG-г буулгаж, alpha-гүй болгоно", async () => {
    const { webp } = await normalizePackshot(
      await cutout(400, 400, { left: 150, top: 50, width: 100, height: 300 }),
    );
    const flat = await flattenPackshot(webp);
    const meta = await sharp(flat).metadata();
    expect(meta.hasAlpha).toBe(false);
    expect(meta.width).toBe(PACKSHOT_CANVAS.width);
    expect(meta.height).toBe(PACKSHOT_CANVAS.height);
    // Зүүн дээд булан — фон.
    const { data } = await sharp(flat)
      .extract({ left: 0, top: 0, width: 1, height: 1 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const hex = `#${[...data.subarray(0, 3)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    // webp-ийн шахалтаас ±2.
    const want = [0xe7, 0xe5, 0xe2];
    [...data.subarray(0, 3)].forEach((v, i) =>
      expect(Math.abs(v - want[i]), hex).toBeLessThanOrEqual(2),
    );
    expect(PACKSHOT_BG).toBe("#e7e5e2");
  });
});
