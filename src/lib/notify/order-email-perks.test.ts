import { describe, expect, it } from "vitest";
import { paidOrderPerks, type PaidPerksInput } from "./order-email-perks";

const SITE = "https://vonscent.mn";
const member: PaidPerksInput = {
  siteUrl: SITE,
  isMember: true,
  pointsEarned: 430,
  reviewPoints: 500,
  owner: { orderId: "o1", tier: null, spins: 0, spinsEarned: 0 },
  autoCoupon: null,
};
const titles = (i: PaidPerksInput) =>
  paidOrderPerks(i)?.items.map((x) => x.title) ?? [];

describe("paidOrderPerks", () => {
  it("100k-аас доош, эрхгүй: хүрдний мөр огт гарахгүй", () => {
    expect(titles(member)).toEqual([
      "+430 V point нэмэгдлээ",
      "Сэтгэгдэл үлдээгээд +500 V point аваарай",
    ]);
  });

  it("өмнөх эрх үлдсэн бол «байна», энэ захиалга авчирсан бол «нэмэгдлээ»", () => {
    const left = { ...member, owner: { ...member.owner!, spins: 2 } };
    expect(titles(left)).toContain("Танд азын хүрд эргүүлэх 2 эрх байна");
    const earned = {
      ...member,
      owner: { ...member.owner!, spins: 3, spinsEarned: 1 },
    };
    expect(titles(earned)).toContain("Азын хүрд эргүүлэх 1 эрх нэмэгдлээ");
  });

  it("түвшин: дараагийн түвшин хүртэл үлдэгдэл, эсвэл шилжсэн", () => {
    const mid = {
      ...member,
      owner: { ...member.owner!, tier: { before: 120_000, added: 43_000 } },
    };
    const perks = paidOrderPerks(mid)!;
    expect(perks.items[0]!.body).toContain("Standard түвшний хувиар");
    expect(titles(mid)).toContain("Gold түвшинд хүрэхэд 837,000₮ дутуу");

    const up = {
      ...member,
      owner: { ...member.owner!, tier: { before: 990_000, added: 43_000 } },
    };
    expect(titles(up)).toContain("Баяр хүргэе! Та Gold түвшинд дэвшлээ");
  });

  it("купон эхэнд, линк нь «Миний купон»", () => {
    const p = paidOrderPerks({
      ...member,
      autoCoupon: { code: "VS10", label: "10%", expiry: "2027.01.10" },
    })!;
    expect(p.items[0]).toMatchObject({
      title: "Танд 10% хөнгөлөлтийн купон бэлэглэлээ: VS10",
      link: { href: `${SITE}/account/coupons` },
    });
  });

  it("зочин: оноо/сэтгэгдэлгүй, бүртгүүлэх урилга", () => {
    const p = paidOrderPerks({
      ...member,
      isMember: false,
      pointsEarned: 0,
      reviewPoints: 0,
      owner: null,
    })!;
    expect(p.title).toBe("Дараагийн худалдан авалтад");
    expect(p.items.map((x) => x.link?.href)).toEqual([`${SITE}/register`]);
  });

  it("юу ч байхгүй бол null — хоосон хайрцаг гарахгүй", () => {
    expect(
      paidOrderPerks({ ...member, pointsEarned: 0, reviewPoints: 0, owner: null }),
    ).toBeNull();
  });
});
