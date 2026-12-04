/**
 * Локал cutout PNG-үүдийг (scripts/cutout-products.py) normalize хийж Storage-д
 * хуулаад үндсэн зургийн мөрийн `product_images.cutout_url`-д бичнэ.
 * Туг `packshot_cutout` (0206), төлөвлөгөө: `Claude outputs/packshot-cutout-plan.md` §3.2 B.
 *
 *   pnpm db:upload-cutouts-dev --dry               # юу хийхийг л хэвлэнэ
 *   pnpm db:upload-cutouts-dev --limit=3           # эхний 3
 *   pnpm db:upload-cutouts-dev                     # бүгд
 *   pnpm db:upload-cutouts-dev slug-a slug-b       # зөвхөн эдгээр
 *   pnpm db:upload-cutouts-dev --rollback          # cutout_url-ийг өмнөх утга руу
 *   pnpm db:upload-cutouts-prod …                  # prod (PNG-үүд ижил)
 *
 *   --dir=.cutouts   PNG-үүдийн хавтас (cutout-products.py-ийн --out)
 *
 * Хуучин `url`-ийг ХӨНДӨХГҮЙ — зөвхөн `cutout_url`. Хуучин cutout объект
 * bucket-д үлдэнэ, тиймээс `--rollback` бол жинхэнэ буцаалт.
 *
 * Бэкап нь орчин бүрд тусдаа файл (Supabase project ref-ээр):
 * `docs/import/enrichment/cutout-backup.<ref>.json`. `image-backup.json`-ийг
 * (prod-ийн анхны зургийн цорын ганц бүртгэл) энэ script ХЭЗЭЭ Ч бичихгүй.
 *
 * Кэш: script бараа бүрт кэш цэвэрлэхгүй. Карт cutout-ыг зөвхөн туг нээлттэй
 * үед харуулдаг ба тугийг асаах нь `revalidatePublic()`-ийг нэг удаа дууддаг —
 * тиймээс энэ script-ийг туг НЭЭХЭЭС ӨМНӨ ажиллуул. Туг аль хэдийн нээлттэй
 * үед дахин ажиллуулсан бол төгсгөлд нь Админ → Feature flag-аас тугийг
 * унтрааж-асаах (эсвэл аливаа барааг хадгалах) нь нэг удаагийн цэвэрлэгээ.
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { normalizePackshot } from "@/lib/ai/packshot-normalize";

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? "product-images";

const argv = process.argv.slice(2);
const opt = (name: string) =>
  argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = argv.includes("--dry");
const rollback = argv.includes("--rollback");
const limit = Number(opt("limit") ?? 0);
const dir = path.resolve(opt("dir") ?? ".cutouts");
const onlySlugs = new Set(argv.filter((a) => !a.startsWith("--")));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.",
  );
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

/** `https://<ref>.supabase.co` → `<ref>`; local бол host. */
const projectRef = new URL(url).hostname.split(".")[0];
const BACKUP = `docs/import/enrichment/cutout-backup.${projectRef}.json`;

interface Target {
  slug: string;
  imageId: string;
  previous: string | null;
  png: string;
}

type Backup = { slug: string; imageId: string; cutoutUrl: string | null };

async function loadTargets(): Promise<Target[]> {
  if (!fs.existsSync(dir)) {
    console.error(
      `${dir} алга — эхлээд scripts/cutout-products.py-г ажиллуул.`,
    );
    process.exit(1);
  }
  const pngs = new Map(
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".png") && f !== "contact-sheet.png")
      .map((f) => [f.slice(0, -4), path.join(dir, f)]),
  );

  const { data, error } = await sb
    .from("products")
    .select("slug, product_images ( id, sort_order, is_visible, cutout_url )")
    .order("slug");
  if (error) throw new Error(`products: ${error.message}`);

  const out: Target[] = [];
  for (const p of (data ?? []) as unknown as {
    slug: string;
    product_images: {
      id: string;
      sort_order: number;
      is_visible: boolean | null;
      cutout_url: string | null;
    }[];
  }[]) {
    if (onlySlugs.size && !onlySlugs.has(p.slug)) continue;
    const png = pngs.get(p.slug);
    if (!png) continue;
    // Карт/каталог уншдаг мөр: эхний ХАРАГДАХ зураг (catalog_items-тэй ижил).
    const main = [...(p.product_images ?? [])]
      .filter((i) => i.is_visible !== false)
      .sort((a, b) => a.sort_order - b.sort_order)[0];
    if (!main) {
      console.error(`  ⚠ ${p.slug}: харагдах зураггүй тул алгасав`);
      continue;
    }
    out.push({
      slug: p.slug,
      imageId: main.id,
      previous: main.cutout_url,
      png,
    });
  }
  return limit > 0 ? out.slice(0, limit) : out;
}

function readBackup(): Backup[] {
  return fs.existsSync(BACKUP)
    ? JSON.parse(fs.readFileSync(BACKUP, "utf8"))
    : [];
}

async function doRollback() {
  const rows = readBackup();
  if (!rows.length) {
    console.error(`${BACKUP} алга — буцаах зүйл алга.`);
    process.exit(1);
  }
  let ok = 0;
  for (const r of rows) {
    if (onlySlugs.size && !onlySlugs.has(r.slug)) continue;
    if (dryRun) {
      console.log(`  • ${r.slug} → ${r.cutoutUrl ?? "null"}`);
      continue;
    }
    const { error } = await sb
      .from("product_images")
      .update({ cutout_url: r.cutoutUrl })
      .eq("id", r.imageId);
    if (error) console.error(`  ✗ ${r.slug}: ${error.message}`);
    else ok++;
  }
  if (!dryRun) console.log(`Буцаалаа: ${ok}/${rows.length}`);
}

async function uploadOne(t: Target): Promise<{ height: number }> {
  const { webp, placed } = await normalizePackshot(fs.readFileSync(t.png));
  const objectPath = `products/${t.slug}/cutout-${randomUUID()}.webp`;
  const { error: upErr } = await sb.storage
    .from(BUCKET)
    .upload(objectPath, webp, {
      contentType: "image/webp",
      upsert: false,
      cacheControl: "31536000",
    });
  if (upErr) throw new Error(`upload: ${upErr.message}`);
  const publicUrl = `${url!.replace(/\/+$/, "")}/storage/v1/object/public/${BUCKET}/${objectPath}`;

  const { error: dbErr } = await sb
    .from("product_images")
    .update({ cutout_url: publicUrl })
    .eq("id", t.imageId);
  if (dbErr) throw new Error(`db: ${dbErr.message}`);
  return { height: placed.height };
}

async function main() {
  console.log(`Сан: ${projectRef} · хавтас: ${dir}`);
  if (rollback) return doRollback();

  const targets = await loadTargets();
  console.log(`${targets.length} бараа (PNG + харагдах үндсэн зурагтай).`);
  if (dryRun) {
    for (const t of targets)
      console.log(
        `  • ${t.slug.padEnd(44)} ${t.previous ? "(cutout дахин солино)" : ""}`,
      );
    console.log(`\n--dry-г хасаж ажиллуул.`);
    return;
  }

  // Өөрчлөхөөс өмнө бэкап. Эхний бичлэг хадгалагдана — дахин ажиллуулахад
  // өмнөх cutout-ыг «анхны» гэж бичихгүй (regen-product-images-ийн дүрэм).
  const bySlug = new Map(readBackup().map((b) => [b.slug, b]));
  let added = 0;
  for (const t of targets) {
    if (bySlug.has(t.slug)) continue;
    bySlug.set(t.slug, {
      slug: t.slug,
      imageId: t.imageId,
      cutoutUrl: t.previous,
    });
    added++;
  }
  fs.writeFileSync(
    BACKUP,
    JSON.stringify(
      [...bySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug)),
      null,
      2,
    ) + "\n",
  );
  console.log(`${BACKUP}: ${added} шинэ бичлэг.\n`);

  const failed: string[] = [];
  let done = 0;
  for (const t of targets) {
    try {
      await uploadOne(t);
      done++;
      console.log(
        `  ✓ ${String(done).padStart(3)}/${targets.length} ${t.slug}`,
      );
    } catch (e) {
      failed.push(`${t.slug}: ${(e as Error).message}`);
      console.error(`  ✗ ${t.slug}: ${(e as Error).message}`);
    }
  }

  console.log(`\nДууслаа: ${done}/${targets.length}.`);
  if (failed.length) {
    console.log(`Алдаа (${failed.length}):`);
    failed.forEach((f) => console.log("  • " + f));
  }
  console.log(
    "Кэш: туг packshot_cutout хаалттай бол нээхэд нэг удаа цэвэрлэгдэнэ. Аль хэдийн нээлттэй бол Админ → Feature flag-аас унтрааж-асаа.",
  );
  console.log(`Буцаах бол: --rollback`);
}

main().catch((e) => {
  console.error("\nАмжилтгүй:", e.message ?? e);
  process.exit(1);
});
