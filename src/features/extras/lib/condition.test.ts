import { describe, expect, it } from "vitest";
import {
  conditionBadges,
  conditionFromAttrs,
  conditionToAttrs,
} from "./condition";

describe("хоосон шилний нөхцөл", () => {
  it("attrs ↔ нөхцөл; хэвийн шил хоосон attrs", () => {
    expect(conditionFromAttrs({ bottle_ml: 100 })).toEqual({
      capMissing: false,
      scratched: false,
      boxed: false,
    });
    expect(conditionFromAttrs(null).boxed).toBe(false);
    const c = { capMissing: true, scratched: false, boxed: true };
    expect(conditionToAttrs(c)).toEqual({ cap_missing: true, boxed: true });
    expect(conditionFromAttrs(conditionToAttrs(c))).toEqual(c);
    expect(conditionToAttrs(undefined)).toEqual({});
  });

  it("зөвхөн хэвийн бусыг харуулна — «Тагтай», «Сэвгүй» гарахгүй", () => {
    expect(
      conditionBadges({ capMissing: false, scratched: false, boxed: false }),
    ).toEqual([]);
    expect(
      conditionBadges({ capMissing: true, scratched: true, boxed: true }).map(
        (b) => b.label,
      ),
    ).toEqual(["Хайрцагтай", "Таггүй", "Сэвтэй"]);
    expect(conditionBadges(null)).toEqual([]);
  });
});
