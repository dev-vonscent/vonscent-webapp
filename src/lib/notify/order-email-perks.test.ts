import { describe, expect, it } from "vitest";
import { paidOrderPerks, type PaidPerksInput } from "./order-email-perks";

const SITE = "https://vonscent.mn";
const member: PaidPerksInput = {
  siteUrl: SITE,
  isMember: true,
  rewards: { points: 430, spins: 0, coupon: null },
  reviewPoints: 500,
  owner: { orderId: "o1", tier: null },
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

  it("бодитоор олгосон урамшуулал вэбтэй ижил дараалал: хүрд → оноо → купон", () => {
    const p = paidOrderPerks({
      ...member,
      rewards: {
        points: 3_000,
        spins: 3,
        coupon: { code: "VS10", label: "10%", endsAt: null },
      },
    })!;
    expect(p.title).toBe("Танд нээгдсэн урамшуулал");
    expect(p.items.slice(0, 3)).toMatchObject([
      {
        title: "Азын хүрд эргүүлэх 3 эрх нээгдлээ",
        link: { href: `${SITE}/lucky-wheel` },
      },
      {
        title: "+3,000 V point нэмэгдлээ",
        link: { label: "Дансаа харах", href: `${SITE}/account/loyalty` },
      },
      {
        title: "Танд 10% хөнгөлөлтийн купон бэлэглэлээ: VS10",
        link: { label: "Купон харах", href: `${SITE}/account/coupons` },
      },
    ]);
  });

  it("бэлгийн картын баримт: хүрдний эрх «нэмэгдлээ», бодит тоогоор", () => {
    const gift = (spins: number) =>
      paidOrderPerks({
        ...member,
        reviewPoints: 0,
        rewards: { points: 0, spins, coupon: null },
        source: "gift_card",
      })!;
    for (const spins of [1, 5]) {
      const p = gift(spins);
      expect(p.title).toBe("Танд нээгдсэн урамшуулал");
      expect(p.items[0]).toMatchObject({
        title: `Азын хүрд эргүүлэх ${spins} эрх нэмэгдлээ`,
        link: { label: "Азын хүрд эргүүлэх", href: `${SITE}/lucky-wheel` },
      });
    }
    // Бараа (өгөгдмөл) хэвээр «нээгдлээ».
    expect(
      titles({ ...member, rewards: { points: 0, spins: 5, coupon: null } }),
    ).toContain("Азын хүрд эргүүлэх 5 эрх нээгдлээ");
  });

  it("түвшин: дараагийн түвшин хүртэл үлдэгдэл, эсвэл шилжсэн", () => {
    const mid = {
      ...member,
      owner: { orderId: "o1", tier: { before: 120_000, added: 43_000 } },
    };
    const perks = paidOrderPerks(mid)!;
    expect(perks.items[0]!.body).toContain("Standard түвшний хувиар");
    expect(titles(mid)).toContain("Gold түвшинд хүрэхэд 837,000₮ дутуу");

    const up = {
      ...member,
      owner: { orderId: "o1", tier: { before: 990_000, added: 43_000 } },
    };
    expect(titles(up)).toContain("Баяр хүргэе! Та Gold түвшинд дэвшлээ");
  });

  it("зочин: оноо/сэтгэгдэлгүй, бүртгүүлэх урилга", () => {
    const p = paidOrderPerks({
      ...member,
      isMember: false,
      rewards: null,
      reviewPoints: 0,
      owner: null,
    })!;
    expect(p.title).toBe("Дараагийн худалдан авалтад");
    expect(p.items.map((x) => x.link?.href)).toEqual([`${SITE}/register`]);
  });

  it("юу ч байхгүй бол null — хоосон хайрцаг гарахгүй", () => {
    expect(
      paidOrderPerks({ ...member, rewards: null, reviewPoints: 0, owner: null }),
    ).toBeNull();
  });
});
