import { beforeEach, describe, expect, it } from "vitest";
import {
  migrateWishlist,
  selectWishCount,
  shouldDropLocalList,
  useWishlist,
} from "./store";

describe("wishlist — ус ба багц (0107)", () => {
  beforeEach(() =>
    useWishlist.setState({
      ids: [],
      collectionIds: [],
      giftCardIds: [],
      owner: null,
    }),
  );

  it("keeps bundles in their own list", () => {
    useWishlist.getState().toggle("p1");
    useWishlist.getState().toggleCollection("c1");
    expect(useWishlist.getState().ids).toEqual(["p1"]);
    expect(useWishlist.getState().collectionIds).toEqual(["c1"]);
    useWishlist.getState().toggleCollection("c1");
    expect(useWishlist.getState().collectionIds).toEqual([]);
  });

  it("clears both lists", () => {
    useWishlist.getState().toggle("p1");
    useWishlist.getState().toggleCollection("c1");
    useWishlist.getState().clear();
    expect(useWishlist.getState()).toMatchObject({
      ids: [],
      collectionIds: [],
    });
  });

  it("keeps gift card designs in their own list and counts them (0234)", () => {
    useWishlist.getState().toggle("p1");
    useWishlist.getState().toggleGiftCard("classic");
    expect(useWishlist.getState().giftCardIds).toEqual(["classic"]);
    expect(selectWishCount(useWishlist.getState())).toBe(2);
    useWishlist.getState().clear();
    expect(useWishlist.getState().giftCardIds).toEqual([]);
  });
});

describe("wishlist — бүртгэл хооронд холилдохгүй", () => {
  it("keeps a guest list so sign-in still merges it", () => {
    expect(shouldDropLocalList(null, null)).toBe(false);
    expect(shouldDropLocalList(null, "user-b")).toBe(false);
    expect(shouldDropLocalList(undefined, "user-b")).toBe(false); // хуучин persist
  });

  it("keeps the signed-in account's own list", () => {
    expect(shouldDropLocalList("user-a", "user-a")).toBe(false);
  });

  it("drops an account's list for a guest or another account", () => {
    expect(shouldDropLocalList("user-a", null)).toBe(true);
    expect(shouldDropLocalList("user-a", "user-b")).toBe(true);
  });

  it("clear() also forgets the owner", () => {
    useWishlist.setState({ ids: ["p1"], giftCardIds: ["classic"], owner: "u" });
    useWishlist.getState().clear();
    expect(useWishlist.getState()).toMatchObject({
      ids: [],
      giftCardIds: [],
      owner: null,
    });
  });
});

describe("wishlist — owner-гүй хуучин (v0) persist", () => {
  it("drops a v0 list: its owner is unknown", () => {
    expect(
      migrateWishlist(
        { ids: ["p1"], collectionIds: [], giftCardIds: ["g"] },
        0,
      ),
    ).toEqual({ ids: [], collectionIds: [], giftCardIds: [], owner: null });
  });

  it("keeps a v1 list as is", () => {
    const v1 = { ids: ["p1"], collectionIds: [], giftCardIds: [], owner: null };
    expect(migrateWishlist(v1, 1)).toBe(v1);
  });
});
