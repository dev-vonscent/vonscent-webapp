import { describe, expect, it } from "vitest";
import { authBackTarget } from "./auth-back-pill";

describe("authBackTarget", () => {
  it("returns to the started gift card design", () => {
    expect(authBackTarget("/login", "/gift-cards/classic")).toEqual({
      href: "/gift-cards/classic",
      label: "Бэлгийн карт руу буцах",
    });
  });

  it("returns to the received gift page from register", () => {
    expect(authBackTarget("/register", "/gift/abc123")).toEqual({
      href: "/gift/abc123",
      label: "Бэлэг рүү буцах",
    });
  });

  it("keeps the shop fallback for other or missing next", () => {
    const shop = { href: "/", label: "Дэлгүүр рүү буцах" };
    expect(authBackTarget("/login", null)).toEqual(shop);
    expect(authBackTarget("/login", "/checkout")).toEqual(shop);
  });

  it("never leaves the site", () => {
    const shop = { href: "/", label: "Дэлгүүр рүү буцах" };
    expect(authBackTarget("/login", "//evil.com/gift/x")).toEqual(shop);
    expect(authBackTarget("/login", "https://evil.com/gift-cards/x")).toEqual(
      shop,
    );
  });

  it("forgot-password still goes back to login", () => {
    expect(authBackTarget("/forgot-password", "/gift/abc")).toEqual({
      href: "/login",
      label: "Нэвтрэх рүү буцах",
    });
  });
});
