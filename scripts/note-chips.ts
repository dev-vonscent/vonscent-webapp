/**
 * Нотын толь (0208) ба chip зураг — туг `note_images`.
 *
 *   pnpm db:note-chips-dev                     # төлөв: хэдэн нот, хэд нь зураггүй
 *   pnpm db:note-chips-dev --seed              # барааны бүх нотыг толь дээр нэмнэ
 *   pnpm db:note-chips-dev --generate          # зураггүй нотуудад (төлбөртэй!)
 *   pnpm db:note-chips-dev --generate --limit=1   # эхний 1 тор (9 нот) — туршилт
 *   pnpm db:note-chips-dev --generate Бергамот Пачули   # зөвхөн эдгээрийг (дахин)
 *   pnpm db:note-chips-dev --sheet             # pending зургийн contact sheet (scratch .html)
 *   pnpm db:note-chips-dev --approve           # бүх pending-ийг батлах
 *   pnpm db:note-chips-dev --approve Бергамот  # зөвхөн эдгээрийг
 *   pnpm db:note-chips-prod --copy-from-dev          # dev-ийн батлагдсан зургийг prod руу (юу хуулахыг хэвлэнэ)
 *   pnpm db:note-chips-prod --copy-from-dev --apply  # хуулна (AI дуудахгүй, үнэгүй)
 *
 * Зураг нь 3×3 тороор (нэг дуудлага = 9 нот) үүсч `pending` төлөвтэй
 * хадгалагдана — дэлгүүрт админ «Нотууд» хуудсанд баталсны дараа л гарна.
 * Төлбөр: gpt-image-2.6-sunburst, 1024px, quality low — нэг торонд ~1.1k token.
 *
 * Prod дээр тугийг нээхээс өмнө `--seed` + `--generate`-ийг ажиллуулна. Туг
 * хаалттай үед `/admin/notes` 404 тул зургийг `--sheet`-ээр нүдээр шалгаад
 * `--approve`-оор батална; муу зургийг `--generate <нэр>`-ээр дахин үүсгэнэ.
 * (Туг хаалттай үед бараа хадгалахад толь өөрөө бөглөгдөхгүй.)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { parseEnv } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  NOTE_COLUMNS,
  ensureNotes,
  generateNoteImages,
  type NoteRow,
} from "@/lib/notes/generate";
import { NOTE_GRID_CELLS } from "@/lib/constants";
import { planNoteCopy } from "@/lib/notes/copy";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY алга");
  const bucket = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET ?? "product-images";
  const db = createClient(url, key, { auth: { persistSession: false } });
  const args = process.argv.slice(2);
  const flag = (f: string) => args.includes(f);
  const limit = Number(args.find((a) => a.startsWith("--limit="))?.slice(8) ?? "0");
  const names = args.filter((a) => !a.startsWith("--"));
  console.log(`Сан: ${new URL(url).hostname.split(".")[0]}`);

  const { data: products, error } = await db
    .from("products")
    .select("notes_top, notes_heart, notes_base");
  if (error) throw error;
  const used = new Set<string>();
  for (const p of products ?? [])
    for (const n of [...p.notes_top, ...p.notes_heart, ...p.notes_base]) used.add(n.trim());

  if (flag("--seed")) {
    const added = await ensureNotes(db, [...used]);
    console.log(`Толь дээр ${added.length} нот нэмэгдлээ.`);
  }

  const { data: all, error: ne } = await db.from("notes").select(NOTE_COLUMNS).order("name");
  if (ne) throw ne;
  const notes = (all ?? []) as NoteRow[];
  const count = (s: NoteRow["image_status"]) => notes.filter((n) => n.image_status === s).length;
  const orphan = notes.filter((n) => !used.has(n.name)).map((n) => n.name);
  const notInDict = [...used].filter((n) => !notes.some((r) => r.name === n));
  console.log(
    `Бараанд ${used.size} нот · толь дээр ${notes.length} (зураггүй ${count("none")}, хүлээгдэж буй ${count("pending")}, батлагдсан ${count("approved")}, татгалзсан ${count("rejected")})`,
  );
  if (notInDict.length) console.log(`Толь дээр байхгүй: ${notInDict.join(", ")} → --seed`);
  if (orphan.length) console.log(`Аль ч бараанд ороогүй: ${orphan.join(", ")}`);

  if (flag("--copy-from-dev")) {
    // Release: prod-ийн нэрийг `normalize-notes`-оор нэгтгэж, `--seed`
    // хийсний дараа. dev дээр баталсан зургийг AI-гүйгээр хуулна.
    const env = parseEnv(readFileSync(".env.dev", "utf8"));
    const srcUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    const srcKey = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!srcUrl || !srcKey) throw new Error(".env.dev: Supabase түлхүүр алга");
    if (new URL(srcUrl).host === new URL(url).host)
      throw new Error("Эх ба зорилтот сан ижил байна — prod-ийн env-ээр ажиллуулна уу");
    const src = createClient(srcUrl, srcKey, { auth: { persistSession: false } });
    const { data: srcNotes, error: se } = await src.from("notes").select(NOTE_COLUMNS);
    if (se) throw se;
    const plan = planNoteCopy((srcNotes ?? []) as NoteRow[], notes, used);
    console.log(
      `\ndev-ээс хуулах: ${plan.copy.length} · аль хэдийн зурагтай: ${plan.kept.length} · dev-д зураггүй: ${plan.missing.length}`,
    );
    if (plan.missing.length)
      console.log(`  Зургийг нь админ «Нотууд»-аас оруулна: ${plan.missing.map((n) => n.name).join(", ")}`);
    if (!flag("--apply")) {
      console.log("\n(Юу ч бичээгүй — хуулахын тулд --apply)");
      return;
    }
    let done = 0;
    for (const { target, source } of plan.copy) {
      const res = await fetch(source.image_url!);
      if (!res.ok) {
        console.log(`  ✗ ${target.name}: татаж чадсангүй (${res.status})`);
        process.exitCode = 1;
        continue;
      }
      const path = `notes/${target.id}-${randomUUID()}.webp`;
      const { error: upErr } = await db.storage
        .from(bucket)
        .upload(path, Buffer.from(await res.arrayBuffer()), {
          contentType: "image/webp",
          cacheControl: "31536000",
        });
      if (upErr) {
        console.log(`  ✗ ${target.name}: ${upErr.message}`);
        process.exitCode = 1;
        continue;
      }
      const { error: ue } = await db
        .from("notes")
        .update({
          name_en: source.name_en,
          visual: source.visual,
          image_url: db.storage.from(bucket).getPublicUrl(path).data.publicUrl,
          image_status: "approved",
          updated_at: new Date().toISOString(),
        })
        .eq("id", target.id);
      if (ue) {
        console.log(`  ✗ ${target.name}: ${ue.message}`);
        process.exitCode = 1;
        continue;
      }
      done++;
    }
    console.log(`\nХуулсан: ${done}/${plan.copy.length}`);
    return;
  }

  if (flag("--sheet")) {
    const pending = notes.filter((n) => n.image_status === "pending" && n.image_url);
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const html = `<!doctype html><meta charset="utf-8"><title>Нотууд (${pending.length})</title>
<style>body{font:13px system-ui;margin:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px}
figure{margin:0;text-align:center}img{width:100%;aspect-ratio:1;border-radius:50%;object-fit:cover}</style>
${pending.map((n) => `<figure><img src="${esc(n.image_url!)}" loading="lazy"><figcaption>${esc(n.name)}<br><small>${esc(n.name_en ?? "")}</small></figcaption></figure>`).join("\n")}`;
    const out = join(tmpdir(), `note-chips-${Date.now()}.html`);
    writeFileSync(out, html);
    console.log(`\nContact sheet (${pending.length} pending): ${out}`);
  }

  if (flag("--approve")) {
    const target = notes.filter(
      (n) => n.image_status === "pending" && n.image_url && (!names.length || names.includes(n.name)),
    );
    if (names.length && target.length !== names.length) {
      const miss = names.filter((n) => !target.some((r) => r.name === n));
      throw new Error(`pending зураггүй: ${miss.join(", ")}`);
    }
    if (target.length) {
      const { error: ue } = await db
        .from("notes")
        .update({ image_status: "approved", updated_at: new Date().toISOString() })
        .in("id", target.map((n) => n.id));
      if (ue) throw ue;
    }
    // Дэлгүүрийн кэш (tag `notes`) энд цэвэрлэгдэхгүй — туг нээгдэхээс өмнө
    // ажиллуулдаг тул шаардлагагүй; нээлттэй үед админ хуудсаар батал.
    console.log(`\nБатлагдсан: ${target.length}`);
    return;
  }

  if (!flag("--generate")) return;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY алга");
  let todo = names.length
    ? notes.filter((n) => names.includes(n.name))
    : notes.filter((n) => n.image_status === "none" && used.has(n.name));
  if (names.length && todo.length !== names.length) {
    const miss = names.filter((n) => !todo.some((r) => r.name === n));
    throw new Error(`Толь дээр алга: ${miss.join(", ")}`);
  }
  if (limit > 0) todo = todo.slice(0, limit * NOTE_GRID_CELLS);
  const grids = Math.ceil(todo.length / NOTE_GRID_CELLS);
  console.log(`\n${todo.length} нот · ${grids} тор (төлбөртэй дуудлага)`);
  let i = 0;
  const res = await generateNoteImages(
    db,
    {
      apiKey,
      bucket,
      onBatch: (b) => console.log(`  [${++i}/${grids}] ${b.join(", ")}`),
    },
    todo,
  );
  console.log(`\nҮүссэн: ${res.done.length}`);
  for (const f of res.failed) console.log(`  ✗ ${f.name}: ${f.error}`);
  if (res.failed.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
