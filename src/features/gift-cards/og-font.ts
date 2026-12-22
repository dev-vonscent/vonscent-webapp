import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Картын PNG (next/og, satori)-д кирилл фонт. Satori woff2 уншдаггүй, харин
 * Google Fonts нь User-Agent-гүй хүсэлтэд TTF буцаадаг. Instance бүрт нэг л
 * удаа татна; унавал фонтгүй (default) зурна — зураг гарахгүй байснаас дээр.
 */
const cache = new Map<number, Promise<ArrayBuffer | null>>();

async function fetchInter(weight: number): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Inter:wght@${weight}`,
      { cache: "force-cache" },
    ).then((r) => (r.ok ? r.text() : ""));
    const url = css.match(
      /src:\s*url\(([^)]+)\)\s*format\('(?:truetype|opentype)'\)/u,
    )?.[1];
    if (!url) return null;
    const res = await fetch(url, { cache: "force-cache" });
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export async function interFonts(): Promise<
  {
    name: string;
    data: ArrayBuffer;
    weight: 400 | 600 | 700;
    style: "normal";
  }[]
> {
  // 600 — preview-ийн semibold (heading, «= N V point»): байхгүй бол satori
  // 700-гаар орлуулж PNG preview-ээс бүдүүн гардаг байв (`layout.ts`).
  const weights = [400, 600, 700] as const;
  const loaded = await Promise.all(
    weights.map((w) => {
      let p = cache.get(w);
      if (!p) {
        p = fetchInter(w);
        cache.set(w, p);
        // Алдаатай бол дараагийн хүсэлт дахин оролдоно.
        void p.then((d) => d ?? cache.delete(w));
      }
      return p;
    }),
  );
  return weights.flatMap((w, i) => {
    const data = loaded[i];
    return data
      ? [{ name: "Inter", data, weight: w, style: "normal" as const }]
      : [];
  });
}

/**
 * Мэндчилгээний Caveat (static TTF — satori variable, woff2 уншдаггүй).
 * Repo-д байгаа файл (`fonts/`, OFL) — runtime-д Google Fonts руу явахгүй.
 * Lambda-д `next.config.ts`-ийн `outputFileTracingIncludes`-ээр орно.
 * Унавал хоосон — мэндчилгээ Inter-ээр зурагдана.
 */
export const GIFT_MESSAGE_OG_FONT_FAMILY = "Caveat, Inter";

let caveatCache: Promise<ArrayBuffer | null> | null = null;

export async function caveatFonts(): Promise<
  { name: string; data: ArrayBuffer; weight: 400; style: "normal" }[]
> {
  if (!caveatCache) {
    caveatCache = readFile(
      join(process.cwd(), "src/features/gift-cards/fonts/Caveat-Regular.ttf"),
    )
      .then((b) => new Uint8Array(b).buffer)
      .catch(() => {
        caveatCache = null;
        return null;
      });
  }
  const data = await caveatCache;
  return data ? [{ name: "Caveat", data, weight: 400, style: "normal" }] : [];
}
