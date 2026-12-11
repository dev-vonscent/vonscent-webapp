/**
 * Одоогийн хэрэглэгчдийг WeSend-ийн харилцагчийн жагсаалтад оруулах / тулгах
 * (туг `sms_marketing`, 0214). Дахин ажиллуулахад аюулгүй (upsert,
 * external_id = user id) — синк алдсан үед (WeSend унасан г.м.) жагсаалтыг
 * сантай тулгахад ч хэрэглэнэ.
 *
 *   pnpm wesend:sync-contacts-dev            # dry-run: тоо л харуулна
 *   pnpm wesend:sync-contacts-dev --apply    # WeSend руу илгээнэ
 *   pnpm wesend:sync-contacts-prod --apply   # .env.prod-д WESEND_API_KEY (live) хэрэгтэй
 *
 * Баталгаажсан утастай профайл л орно. Татгалзсан / хориглосон → marketing.sms
 * = false; бусдад marketing илгээхгүй (шинэ бол `unknown`, байгаа бол хэвээр) —
 * `contactFromProfile`, route-уудтай ижил дүрэм.
 *
 * Туг санд хаалттай бол татгалзана: хаалттай үед гадагш өгөгдөл хуримтлуулахгүй.
 * Sandbox key-ээр оруулсан харилцагч WeSend-д тусдаа жагсаалтад орж 30 хоногт
 * устгагдана (dashboard-д харагдахгүй).
 *
 * `src/lib/wesend.ts` нь server-only тул энд импортлохгүй — нимгэн fetch.
 */
import { createClient } from "@supabase/supabase-js";
import {
  contactFromProfile,
  type ContactPayload,
  type ContactProfile,
} from "../src/lib/wesend-contacts-lib";

const apply = process.argv.includes("--apply");
const BULK_MAX = 1000;
const PAGE = 1000;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const wesendKey = process.env.WESEND_API_KEY?.trim() ?? "";
if (!url || !key) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY алга.");
  process.exit(1);
}
if (apply && !wesendKey) {
  console.error("✖ WESEND_API_KEY алга (env файлд нэм).");
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

async function flagEnabled(): Promise<boolean> {
  const { data, error } = await sb
    .from("feature_flags")
    .select("enabled")
    .eq("key", "sms_marketing")
    .maybeSingle();
  if (error) throw new Error(`feature_flags: ${error.message}`);
  return Boolean((data as { enabled: boolean } | null)?.enabled);
}

async function loadContacts(): Promise<ContactPayload[]> {
  const out: ContactPayload[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb
      .from("profiles")
      .select(
        "id, full_name, phone, phone_verified, is_blocked, sms_marketing_opt_out_at",
      )
      .eq("phone_verified", true)
      .not("phone", "is", null)
      .order("created_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`profiles: ${error.message}`);
    const rows = (data ?? []) as ContactProfile[];
    for (const row of rows) {
      const c = contactFromProfile(row);
      if (c) out.push(c);
    }
    if (rows.length < PAGE) break;
  }
  return out;
}

async function sendBulk(
  contacts: ContactPayload[],
): Promise<{ created: number; updated: number }> {
  const res = await fetch("https://api.wesend.mn/v1/contacts/bulk", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${wesendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ contacts }),
    signal: AbortSignal.timeout(60_000),
  });
  const json = (await res.json().catch(() => null)) as {
    created?: number;
    updated?: number;
    error?: { code?: string; message?: string };
  } | null;
  if (!res.ok) {
    throw new Error(
      `WeSend ${res.status} ${json?.error?.code ?? ""} ${json?.error?.message ?? ""}`.trim(),
    );
  }
  return { created: json?.created ?? 0, updated: json?.updated ?? 0 };
}

async function main() {
  if (!(await flagEnabled())) {
    console.error(
      "✖ `sms_marketing` туг энэ санд хаалттай — эхлээд Админ → Feature flag-аас нээ.",
    );
    process.exit(1);
  }

  const contacts = await loadContacts();
  const optedOut = contacts.filter((c) => c.marketing?.sms === false).length;
  console.log(
    `Сан: ${new URL(url!).host}\n` +
      `Харилцагч: ${contacts.length} (татгалзсан/хориглосон: ${optedOut})\n` +
      `WeSend key: ${wesendKey ? (wesendKey.startsWith("ws_test_") ? "sandbox" : "live") : "—"}`,
  );
  if (!apply) {
    console.log("Dry-run. Илгээх бол --apply.");
    return;
  }

  let created = 0;
  let updated = 0;
  for (let i = 0; i < contacts.length; i += BULK_MAX) {
    const chunk = contacts.slice(i, i + BULK_MAX);
    const r = await sendBulk(chunk);
    created += r.created;
    updated += r.updated;
    console.log(
      `  ${Math.min(i + BULK_MAX, contacts.length)}/${contacts.length} — шинэ ${r.created}, шинэчилсэн ${r.updated}`,
    );
  }
  console.log(`✔ Дууслаа: шинэ ${created}, шинэчилсэн ${updated}.`);
}

main().catch((err) => {
  console.error("✖", err instanceof Error ? err.message : err);
  process.exit(1);
});
