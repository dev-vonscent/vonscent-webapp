/**
 * Rembg-ээр муу гарсан барааны cutout-ыг AI-аар (gpt-image-2.6-sunburst,
 * тунгалаг фон) дахин хийнэ — шинэ барааны урсгалын prompt
 * (`CUTOUT_PROMPT`). Туг `packshot_cutout`.
 *
 *   pnpm db:ai-cutouts-dev <slug>=<source> …   [--dry] [--size=1024x1536]
 *
 *   source: backup | reference | current
 *     backup    — docs/import/enrichment/image-backup.json (анхны зураг)
 *     reference — products.reference_image_url
 *     current   — одоогийн үндсэн зураг (AI packshot)
 *
 * САНД ЮУ Ч БИЧИХГҮЙ — `.cutouts/<slug>.png`-г солино (хуучин rembg хувилбар
 * `.cutouts/rembg/`-д хадгалагдана), manifest-д `ai:<source>` гэж тэмдэглэнэ.
 * Шалгасны дараа: `pnpm db:upload-cutouts-dev <slug> …`.
 *
 * **Төлбөртэй** — бараа бүрт нэг image edit. Квот минутад 5 input зураг тул
 * зэрэг 3 (regen-product-images.ts-ийн тайлбар).
 *
 * Requires OPENAI_API_KEY + NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { CUTOUT_PROMPT } from "@/lib/ai/cutout-prompt";
import { assertCutout } from "@/lib/ai/packshot-normalize";

const MODEL = "gpt-image-2.6-sunburst";
const DIR = ".cutouts";
const BACKUP = "docs/import/enrichment/image-backup.json";
const CONCURRENCY = 3;
const SOURCES = ["backup", "reference", "current"] as const;
type Source = (typeof SOURCES)[number];

const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry");
const size = argv.find((a) => a.startsWith("--size="))?.slice(7) ?? "1024x1536";
const jobs = argv
  .filter((a) => !a.startsWith("--"))
  .map((a) => {
    const [slug, source = "backup"] = a.split("=");
    if (!SOURCES.includes(source as Source)) {
      console.error(`${a}: source нь ${SOURCES.join("|")}`);
      process.exit(1);
    }
    return { slug, source: source as Source };
  });
if (!jobs.length) {
  console.error(
    "Жишээ: pnpm db:ai-cutouts-dev slug-a=reference slug-b=current",
  );
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const openaiKey = process.env.OPENAI_API_KEY;
if (!url || !key || (!openaiKey && !dryRun)) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / OPENAI_API_KEY.",
  );
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

async function sourceUrls(): Promise<
  Map<string, Record<Source, string | null>>
> {
  const backup = new Map<string, string>(
    (
      JSON.parse(fs.readFileSync(BACKUP, "utf8")) as {
        slug: string;
        url: string;
      }[]
    ).map((b) => [b.slug, b.url]),
  );
  const { data, error } = await sb
    .from("products")
    .select(
      "slug, reference_image_url, product_images ( url, sort_order, is_visible )",
    )
    .in(
      "slug",
      jobs.map((j) => j.slug),
    );
  if (error) throw new Error(error.message);
  const out = new Map<string, Record<Source, string | null>>();
  for (const p of (data ?? []) as unknown as {
    slug: string;
    reference_image_url: string | null;
    product_images: {
      url: string;
      sort_order: number;
      is_visible: boolean | null;
    }[];
  }[]) {
    const main = [...p.product_images]
      .filter((i) => i.is_visible !== false)
      .sort((a, b) => a.sort_order - b.sort_order)[0];
    out.set(p.slug, {
      backup: backup.get(p.slug) ?? null,
      reference: p.reference_image_url,
      current: main?.url ?? null,
    });
  }
  return out;
}

interface OpenAiImageResponse {
  data?: { b64_json?: string }[];
  error?: { message?: string };
}

async function generate(ref: Buffer): Promise<Buffer> {
  let lastError = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    const form = new FormData();
    form.append("model", MODEL);
    form.append(
      "image",
      new Blob([new Uint8Array(ref)], { type: "image/png" }),
      "reference.png",
    );
    form.append("prompt", CUTOUT_PROMPT);
    form.append("size", size);
    form.append("quality", "high");
    form.append("background", "transparent");
    form.append("output_format", "png");
    form.append("n", "1");
    const res = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${openaiKey}` },
      body: form,
      signal: AbortSignal.timeout(600_000),
    });
    const json = (await res
      .json()
      .catch(() => null)) as OpenAiImageResponse | null;
    if (res.ok && json?.data?.[0]?.b64_json)
      return Buffer.from(json.data[0].b64_json, "base64");
    lastError = json?.error?.message || `HTTP ${res.status}`;
    if (!(res.status === 429 || res.status >= 500)) break;
    await new Promise((r) => setTimeout(r, 65_000 * (attempt + 1)));
  }
  throw new Error(lastError);
}

async function main() {
  const urls = await sourceUrls();
  const manifestPath = path.join(DIR, "manifest.json");
  const manifest: Record<string, { source: string; url: string }> =
    fs.existsSync(manifestPath)
      ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
      : {};

  const plan = jobs.map((j) => ({
    ...j,
    url: urls.get(j.slug)?.[j.source] ?? null,
  }));
  for (const p of plan)
    console.log(
      `  • ${p.slug.padEnd(46)} ${p.source}${p.url ? "" : "  ✗ эх зураг алга"}`,
    );
  if (dryRun) {
    console.log(
      `\n${plan.filter((p) => p.url).length} зураг (төлбөртэй) · ${MODEL} · ${size}. --dry-г хас.`,
    );
    return;
  }

  fs.mkdirSync(path.join(DIR, "rembg"), { recursive: true });
  const failed: string[] = [];
  let next = 0;
  let done = 0;
  const work = plan.filter((p) => p.url);
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, work.length) }, async () => {
      for (;;) {
        const p = work[next++];
        if (!p) return;
        try {
          const res = await fetch(p.url!, {
            signal: AbortSignal.timeout(60_000),
          });
          if (!res.ok) throw new Error(`эх зураг ${res.status}`);
          const png = await sharp(Buffer.from(await res.arrayBuffer()))
            .png()
            .toBuffer();
          const out = await generate(png);
          await assertCutout(out);
          const dest = path.join(DIR, `${p.slug}.png`);
          const old = path.join(DIR, "rembg", `${p.slug}.png`);
          if (fs.existsSync(dest) && !fs.existsSync(old))
            fs.renameSync(dest, old);
          fs.writeFileSync(dest, out);
          manifest[p.slug] = { source: `ai:${p.source}`, url: p.url! };
          fs.writeFileSync(
            manifestPath,
            JSON.stringify(manifest, null, 2) + "\n",
          );
          console.log(
            `  ✓ ${String(++done).padStart(2)}/${work.length} ${p.slug} ← ${p.source}`,
          );
        } catch (e) {
          failed.push(`${p.slug}: ${(e as Error).message}`);
          console.error(`  ✗ ${p.slug}: ${(e as Error).message}`);
        }
      }
    }),
  );
  console.log(`\nДууслаа: ${done}/${work.length}.`);
  failed.forEach((f) => console.log("  • " + f));
}

main().catch((e) => {
  console.error("\nАмжилтгүй:", e.message ?? e);
  process.exit(1);
});
