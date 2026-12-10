import { describe, expect, it } from "vitest";
import { groupBankLinks } from "./qpay-banks";

const link = (scheme: string, name = scheme) => ({
  name,
  link: `${scheme}://q?qPay_QRcode=x`,
});

describe("groupBankLinks", () => {
  it("2026-12: TDB-ийн шинэ `tdbbankv2` scheme Хаан банкны дараа, «Банк» бүлэгт", () => {
    const groups = groupBankLinks([
      link("qpaywallet"),
      link("xacbank"),
      link("tdbbankv2", "Trade and Development bank"),
      link("khanbank"),
      link("netpay", "NetPay"),
    ]);
    expect(groups.map((g) => g.category)).toEqual(["bank", "wallet"]);
    const banks = groups[0].banks;
    expect(banks.map((b) => b.name)).toEqual([
      "Хаан банк",
      "TDB online",
      "Хас банк",
    ]);
    // Линк нь QPay-ийнх хэвээр — зөвхөн байрлал, нэр нь манайх.
    expect(banks[1].link).toBe("tdbbankv2://q?qPay_QRcode=x");
    expect(groups[1].banks.map((b) => b.name)).toContain("NetPay");
  });

  it("танигдаагүй scheme «Бусад» бүлэгт", () => {
    const groups = groupBankLinks([link("khanbank"), link("newapp", "New")]);
    expect(groups.at(-1)?.category).toBe("other");
  });
});
