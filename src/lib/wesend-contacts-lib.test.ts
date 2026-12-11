import { describe, expect, it } from "vitest";
import { contactFromProfile, type ContactProfile } from "./wesend-contacts-lib";

const BASE: ContactProfile = {
  id: "u1",
  full_name: "  Бат Болд ",
  phone: "99112233",
  phone_verified: true,
  is_blocked: false,
  sms_marketing_opt_out_at: null,
};

describe("contactFromProfile", () => {
  it("leaves marketing out by default so WeSend keeps it `unknown`", () => {
    expect(contactFromProfile(BASE)).toEqual({
      external_id: "u1",
      phone: "99112233",
      name: "Бат Болд",
    });
  });

  it("skips unverified, missing or malformed phones", () => {
    expect(contactFromProfile(null)).toBeNull();
    expect(contactFromProfile({ ...BASE, phone_verified: false })).toBeNull();
    expect(contactFromProfile({ ...BASE, phone: null })).toBeNull();
    expect(contactFromProfile({ ...BASE, phone: "9911223" })).toBeNull();
  });

  it("marks opted-out and blocked users as sms=false, even with opt-in", () => {
    const optedOut = { ...BASE, sms_marketing_opt_out_at: "2026-12-11T00:00:00Z" };
    expect(contactFromProfile(optedOut)?.marketing).toEqual({ sms: false });
    expect(
      contactFromProfile({ ...BASE, is_blocked: true }, { marketingOptIn: true })
        ?.marketing,
    ).toEqual({ sms: false });
  });

  it("sends sms=true only on an explicit opt-in", () => {
    expect(
      contactFromProfile(BASE, { marketingOptIn: true })?.marketing,
    ).toEqual({ sms: true });
  });

  it("omits an empty name and caps a long one at 120", () => {
    expect(contactFromProfile({ ...BASE, full_name: "  " })).not.toHaveProperty(
      "name",
    );
    expect(
      contactFromProfile({ ...BASE, full_name: "а".repeat(200) })?.name,
    ).toHaveLength(120);
  });
});
