import { describe, expect, it } from "vitest";
import { canWrapOrder } from "./wrappable";

const none = { items: [], collections: [], extras: [] };
const tool = { mode: "local_quantity", sealed: false } as const;
const sealed = { mode: "local_quantity", sealed: true } as const;
const leftover = { mode: "leftover_liquid", sealed: false } as const;

describe("canWrapOrder", () => {
  it("үнэртэн, багц, бүтэн үнэртэн, үлдэгдэлтэй шил — гарна", () => {
    expect(canWrapOrder({ ...none, items: [{}] })).toBe(true);
    expect(canWrapOrder({ ...none, collections: [{}] })).toBe(true);
    expect(canWrapOrder({ ...none, extras: [sealed] })).toBe(true);
    expect(canWrapOrder({ ...none, extras: [leftover] })).toBe(true);
  });

  it("зөвхөн дагалдах хэрэгсэл, хоосон шил — гарахгүй", () => {
    expect(canWrapOrder(none)).toBe(false);
    expect(canWrapOrder({ ...none, extras: [tool, tool] })).toBe(false);
  });

  it("холимог захиалгад нэг нь л хангалттай", () => {
    expect(canWrapOrder({ ...none, extras: [tool, sealed] })).toBe(true);
    expect(canWrapOrder({ ...none, items: [{}], extras: [tool] })).toBe(true);
  });

  it("`sealed` тэмдэггүй хуучин сагсны мөр — гарна", () => {
    expect(
      canWrapOrder({ ...none, extras: [{ mode: "local_quantity" }] }),
    ).toBe(true);
  });
});
