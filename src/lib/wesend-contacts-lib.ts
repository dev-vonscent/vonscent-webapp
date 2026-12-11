/**
 * Профайл → WeSend харилцагч. Цэвэр функц: route-ууд (`wesend-contacts.ts`)
 * болон `scripts/wesend-sync-contacts.ts` хоёулаа ашиглана.
 */

/** WeSend-ийн `name` хязгаар. */
const NAME_MAX = 120;

export interface ContactProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  phone_verified: boolean | null;
  is_blocked: boolean | null;
  sms_marketing_opt_out_at: string | null;
}

export interface ContactPayload {
  external_id: string;
  phone: string;
  name?: string;
  marketing?: { sms: boolean };
}

/**
 * - Баталгаажаагүй / буруу утастай бол `null` — синк хийхгүй.
 * - Татгалзсан эсвэл хориглосон → `marketing.sms: false`.
 * - `marketingOptIn` (хэрэглэгч унтраалтаа асаасан, админ хоригийг нээсэн) →
 *   `true`: өмнө нь манай тавьсан `false`-ыг цуцална.
 * - Бусад үед `marketing`-ийг илгээхгүй: шинэ харилцагч `unknown` болж,
 *   байгаа харилцагчийн төлөв хэвээр үлдэнэ.
 */
export function contactFromProfile(
  profile: ContactProfile | null,
  opts: { marketingOptIn?: boolean } = {},
): ContactPayload | null {
  if (!profile?.phone_verified) return null;
  const phone = profile.phone ?? "";
  if (!/^\d{8}$/u.test(phone)) return null;

  const payload: ContactPayload = { external_id: profile.id, phone };
  const name = profile.full_name?.trim().slice(0, NAME_MAX);
  if (name) payload.name = name;

  if (profile.is_blocked || profile.sms_marketing_opt_out_at) {
    payload.marketing = { sms: false };
  } else if (opts.marketingOptIn) {
    payload.marketing = { sms: true };
  }
  return payload;
}
