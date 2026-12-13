import { describe, expect, it } from "vitest";
import {
  countReviewChars,
  moderatedReviewInputSchema,
  reviewInputSchema,
  reviewModerationSchema,
  reviewPageSchema,
} from "./review";

const P = "6f1c1e8e-1d0b-4a8e-9f55-0c1f3b7a2d11";
const C = "0589d723-5b37-4e0c-9ca1-3b197178d142";

describe("review validators — ус эсвэл багц (0107)", () => {
  it("accepts a product review and a collection review", () => {
    expect(
      reviewInputSchema.safeParse({ productId: P, rating: 5 }).success,
    ).toBe(true);
    expect(
      reviewInputSchema.safeParse({ collectionId: C, rating: 4 }).success,
    ).toBe(true);
  });

  it("needs exactly one target", () => {
    expect(reviewInputSchema.safeParse({ rating: 5 }).success).toBe(false);
    expect(
      reviewInputSchema.safeParse({ productId: P, collectionId: C, rating: 5 })
        .success,
    ).toBe(false);
  });

  it("pages either target", () => {
    expect(
      reviewPageSchema.safeParse({ collectionId: C, offset: "5" }).success,
    ).toBe(true);
    expect(reviewPageSchema.safeParse({ offset: 0 }).success).toBe(false);
  });
});

describe("moderated review validators (0162)", () => {
  it("counts characters without whitespace", () => {
    expect(countReviewChars("а б\nв\tг ")).toBe(4);
  });

  it("needs 50 non-space characters (0221)", () => {
    const spaced = "аб ".repeat(24); // 48 тэмдэгт + 24 зай
    expect(
      moderatedReviewInputSchema.safeParse({
        productId: P,
        rating: 5,
        body: spaced,
      }).success,
    ).toBe(false);
    expect(
      moderatedReviewInputSchema.safeParse({
        productId: P,
        rating: 5,
        body: spaced + "вг",
      }).success,
    ).toBe(true);
  });

  it("rejects need a known reason", () => {
    expect(
      reviewModerationSchema.safeParse({
        action: "reject",
        reason: "profanity",
      }).success,
    ).toBe(true);
    expect(
      reviewModerationSchema.safeParse({ action: "reject", reason: "spam" })
        .success,
    ).toBe(false);
    expect(reviewModerationSchema.safeParse({ action: "reject" }).success).toBe(
      false,
    );
  });

  it("«Бусад» шалтгаан тайлбартай байх ёстой (0167)", () => {
    const other = { action: "reject", reason: "other" } as const;
    expect(reviewModerationSchema.safeParse(other).success).toBe(false);
    expect(
      reviewModerationSchema.safeParse({ ...other, note: "   " }).success,
    ).toBe(false);
    expect(
      reviewModerationSchema.safeParse({ ...other, note: "Өөр барааны тухай" })
        .success,
    ).toBe(true);
    expect(
      reviewModerationSchema.safeParse({ ...other, note: "x".repeat(301) })
        .success,
    ).toBe(false);
  });
});
