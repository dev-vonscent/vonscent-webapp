import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  DESIGN_IMAGE,
  designImagePath,
  designImageSizeError,
  designImageTargetSize,
  isDesignImagePath,
} from "./design-image";
import { processDesignImage } from "./design-image-server";

describe("designImageSizeError", () => {
  it("1200:756 харьцааг хүлээн авна", () => {
    expect(designImageSizeError(2400, 1512)).toBeNull();
    expect(designImageSizeError(1200, 756)).toBeNull();
    // AI-ийн түгээмэл гаралт (1.5) — төвөөс тайрагдана.
    expect(designImageSizeError(1536, 1024)).toBeNull();
  });
  it("өөр харьцаа, жижиг зургийг татгалзана", () => {
    expect(designImageSizeError(1920, 1080)).toMatch(/Харьцаа/u);
    expect(designImageSizeError(1600, 1200)).toMatch(/Харьцаа/u);
    expect(designImageSizeError(1024, 1536)).toMatch(/Харьцаа/u);
    expect(designImageSizeError(600, 378)).toMatch(/жижиг/u);
    expect(designImageSizeError(0, 0)).not.toBeNull();
  });
});

describe("designImageTargetSize", () => {
  it("2400 өргөнд хашиж, яг 1200:756 болгоно", () => {
    expect(designImageTargetSize(4800, 3024)).toEqual({
      width: 2400,
      height: 1512,
    });
    expect(designImageTargetSize(1536, 1024)).toEqual({
      width: 1536,
      height: 968,
    });
    expect(designImageTargetSize(1300, 819)).toEqual({
      width: 1300,
      height: 819,
    });
  });
});

describe("storage path", () => {
  const H = "0123456789abcdef";
  it("загварын id, тал, hash-тай шинэ нэртэй .jpg", () => {
    expect(designImagePath("birthday", "front", H)).toBe(
      `gift-card-designs/birthday/front-${H}.jpg`,
    );
    expect(designImagePath("birthday", "back", H)).toBe(
      `gift-card-designs/birthday/back-${H}.jpg`,
    );
  });
  it("нүүр: тухайн загварын front-, эсвэл хуучин хэлбэр", () => {
    expect(
      isDesignImagePath(
        "birthday",
        "front",
        `gift-card-designs/birthday/front-${H}.jpg`,
      ),
    ).toBe(true);
    // #396-ийн угтваргүй, хуучин ерөнхий upload.
    expect(
      isDesignImagePath(
        "birthday",
        "front",
        `gift-card-designs/birthday/${H}.jpg`,
      ),
    ).toBe(true);
    expect(
      isDesignImagePath("birthday", "front", "gift-cards/3e8f-uuid.webp"),
    ).toBe(true);
    // Нөгөө тал, өөр загвар, өөр хавтас.
    expect(
      isDesignImagePath(
        "birthday",
        "front",
        `gift-card-designs/birthday/back-${H}.jpg`,
      ),
    ).toBe(false);
    expect(
      isDesignImagePath(
        "birthday",
        "front",
        `gift-card-designs/love/front-${H}.jpg`,
      ),
    ).toBe(false);
    expect(isDesignImagePath("birthday", "front", "products/x/y.webp")).toBe(
      false,
    );
    expect(isDesignImagePath("birthday", "front", "banners/hero.webp")).toBe(
      false,
    );
    expect(
      isDesignImagePath(
        "birthday",
        "front",
        `gift-card-designs/birthday/../love/front-${H}.jpg`,
      ),
    ).toBe(false);
  });
  it("ар: зөвхөн тухайн загварын back-", () => {
    expect(
      isDesignImagePath(
        "birthday",
        "back",
        `gift-card-designs/birthday/back-${H}.jpg`,
      ),
    ).toBe(true);
    expect(
      isDesignImagePath(
        "birthday",
        "back",
        `gift-card-designs/birthday/front-${H}.jpg`,
      ),
    ).toBe(false);
    expect(
      isDesignImagePath(
        "birthday",
        "back",
        `gift-card-designs/birthday/${H}.jpg`,
      ),
    ).toBe(false);
    expect(
      isDesignImagePath("birthday", "back", "gift-cards/3e8f-uuid.webp"),
    ).toBe(false);
    expect(
      isDesignImagePath(
        "birthday",
        "back",
        `gift-card-designs/love/back-${H}.jpg`,
      ),
    ).toBe(false);
  });
});

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: "#C2245C" } })
    .png()
    .toBuffer()
    .then((b) => new Uint8Array(b).buffer);

describe("processDesignImage", () => {
  it("том зургийг 2400×1512 JPEG болгоно, version нь агуулгын hash", async () => {
    const out = await processDesignImage(await png(3000, 1890));
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect([out.width, out.height]).toEqual([
      DESIGN_IMAGE.width,
      DESIGN_IMAGE.height,
    ]);
    const meta = await sharp(out.data).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual([
      "jpeg",
      2400,
      1512,
    ]);
    expect(out.version).toMatch(/^[0-9a-f]{16}$/u);
  });
  it("буруу харьцаа, зураг биш файлыг татгалзана", async () => {
    expect((await processDesignImage(await png(1920, 1080))).ok).toBe(false);
    const junk = new TextEncoder().encode("not an image").buffer as ArrayBuffer;
    expect(await processDesignImage(junk)).toEqual({
      ok: false,
      message: "Зургийг уншиж чадсангүй.",
    });
  });
});
