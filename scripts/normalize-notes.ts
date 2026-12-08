/**
 * Барааны нотын нэрийг нэг мөр болгоно (нотын зураг — feat/note-images).
 *
 *   pnpm db:normalize-notes-dev            # юу өөрчлөгдөхийг л хэвлэнэ
 *   pnpm db:normalize-notes-dev --apply    # бичнэ (өмнөх утгыг backup-д)
 *   pnpm db:normalize-notes-dev --restore  # backup-аас буцаана (зөвхөн хөндсөн бараа/орчуулга)
 *
 * Санд бичнэ, кэш цэвэрлэхгүй: ISR хуудас шинэ нэрийг дахин үүсэхэд (≤3600с)
 * эсвэл дараагийн админ хадгалалтаар харуулна.
 *
 * `products.notes_*` нь чөлөөт текст тул нэг нот хэд хэдэн нэрээр бичигдсэн
 * (Жасмин / Мэлрэг, Ягаан перец / Ягаан чинжүү, `бергамот`). Нот бүрт нэг
 * зураг өгөхөөс өмнө нэрийг нэг болгох хэрэгтэй.
 *
 * Нэр сонгох дүрэм: монголд тогтсон үг байвал түүнийг (Хуш мод, Мэлрэг,
 * Цахилдаг, Гүргэм, Задь, Туулайн бөөр), хоёулаа тогтсон бол олонх
 * бараанд бичигдсэнийг (Дарчин) авна. «Хуш» = Cedrus — mn.wikipedia «Хуш».
 *
 * Мөн `note_translations`-ийн буруу/дутуу англи нэрийг засна (Ирис =
 * «Caramel» гэж буруу орсон байв — сүрчигт ирис бол цахилдаг цэцэг).
 *
 * Idempotent: дахин ажиллуулахад өөрчлөх зүйлгүй бол юу ч бичихгүй.
 */
import * as fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { normalizeNoteList } from "@/lib/notes/aliases";

/**
 * `note_translations`-д бичих англи нэр (нэр солигдсоны дараах нэрээр).
 * `null` = мөрийг устгана (нэр нь солигдож алга болсон).
 */
const TRANSLATIONS: Record<string, { en: string; is_abstract?: boolean } | null> = {
  Мускус: { en: "Musk", is_abstract: true },
  "Иланг-иланг": { en: "Ylang-ylang" },
  "Нунтаглаг нот": { en: "Powdery notes", is_abstract: true },
  Бүйлс: { en: "Almond" },
  "Савангийн аккорд": { en: "Soap" },
  "Наргилын сүү": { en: "Coconut milk" },
  "Ванилийн түрс": { en: "Vanilla caviar" },
  "Ванилийн абсолют": { en: "Vanilla absolute" },
  "Ванилийн цахирмаа": { en: "Vanilla orchid" },
  "Энэтхэгийн мэлрэг": { en: "Indian jasmine" },
  "Туулайн бөөр": { en: "Chestnut" },
  Задь: { en: "Nutmeg" },
  "Индонезийн задь": { en: "Indonesian nutmeg" },
  Гүргэм: { en: "Saffron" },
  Цахилдаг: { en: "Iris" },
  "Флоренцийн цахилдаг": { en: "Florentine iris" },
  "Цахилдагийн үндэсний абсолют": { en: "Orris absolute" },
  "Цахилдагийн үндэсний концрет": { en: "Orris concrete" },
  "Цахилдагийн үндэсний тос": { en: "Orris butter" },
  "Хуш мод": { en: "Cedarwood" },
  "Атласын хуш": { en: "Atlas cedar" },
  "Гималайн хуш": { en: "Himalayan cedar" },
  "Виржинийн хуш": { en: "Virginia cedar" },
  "Хуш модны навч": { en: "Cedar leaf" },
  "Сицилийн цитрон": { en: "Sicilian citron" },
  Мэлрэг: { en: "Jasmine" },
  "Самбак мэлрэг": { en: "Jasmine sambac" },
  "Хятад мэлрэг": { en: "Chinese jasmine" },
  "Том цэцэгт мэлрэг": { en: "Jasmine grandiflorum" },
  "Египетийн том цэцэгт мэлрэг": { en: "Egyptian jasmine grandiflorum" },
  "Мэлрэгийн абсолют": { en: "Jasmine absolute" },
  "Том цэцэгт мэлрэгийн абсолют": { en: "Jasminum grandiflorum absolute" },
  "Явагийн ветивер": { en: "Java vetiver" },
  "Элеми давирхай": { en: "Elemi resin" },
  "Эрдэс амбер": { en: "Mineral amber", is_abstract: true },
  "Ягаан чинжүү": { en: "Pink pepper" },
  "Хар чинжүү": { en: "Black pepper" },
  "Гуаяк мод": { en: "Guaiac wood" },
  "Цээнэ цэцэг": { en: "Peony" },
  "Замбага цэцэг": { en: "Magnolia" },
  "Хүж": { en: "Incense" },
  // Нэр нь солигдсон хуучин мөрүүд
  Ирис: null,
  "Ягаан перец": null,
  "Хар перец": null,
  "Гваяк мод": null,
  "Гуаиак модны эссенци": null,
  "Ява ветивер": null,
  "Элемийн давирхай": null,
  "Эрдэсийн амбер": null,
  "Хүрэн самар": null,
  "Хуш модны өнгө": null,
  "Виржинийн хуш мод": null,
  Муск: null,
  "Бензойн давирхай": null,
  "Клэри шалфей": null,
  Арьс: null,
  Шанцай: null,
  Пион: null,
  Замбага: null,
  Пралине: null,
  "Булцуу цэцэг": null,
  "Модлог нот": null,
  "Модлог нотууд": null,
  "Модлог аккорд": null,
  "Озоник аккорд": null,
};

type Tier = "notes_top" | "notes_heart" | "notes_base";
const TIERS: Tier[] = ["notes_top", "notes_heart", "notes_base"];

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY алга");
  const ref = new URL(url).hostname.split(".")[0];
  const backupPath = `docs/import/enrichment/notes-backup.${ref}.json`;
  const apply = process.argv.includes("--apply");
  const restore = process.argv.includes("--restore");
  const db = createClient(url, key, { auth: { persistSession: false } });
  console.log(`Сан: ${ref}`);

  if (restore) {
    // Зөвхөн энэ script-ийн хөндсөн зүйлийг буцаана: --apply-аас хойш админ
    // засварласан бусад бараа, орчуулгыг дарахгүй.
    const b = JSON.parse(fs.readFileSync(backupPath, "utf8")) as {
      products: { id: string; notes_top: string[]; notes_heart: string[]; notes_base: string[] }[];
      translations: { mn: string; en: string; is_abstract: boolean }[];
      changed?: string[];
    };
    const changed = new Set(
      b.changed ??
        b.products
          .filter((p) => TIERS.some((t) => JSON.stringify(normalizeNoteList(p[t] ?? [])) !== JSON.stringify(p[t])))
          .map((p) => p.id),
    );
    const restoreProducts = b.products.filter((p) => changed.has(p.id));
    for (const p of restoreProducts) {
      const { error } = await db.from("products").update({
        notes_top: p.notes_top, notes_heart: p.notes_heart, notes_base: p.notes_base,
      }).eq("id", p.id);
      if (error) throw error;
    }
    const keys = Object.keys(TRANSLATIONS);
    const { error: de } = await db.from("note_translations").delete().in("mn", keys);
    if (de) throw de;
    const back = b.translations.filter((r) => keys.includes(r.mn));
    if (back.length) {
      const { error } = await db.from("note_translations").insert(back);
      if (error) throw error;
    }
    console.log(`Буцаалаа: ${restoreProducts.length} бараа, ${keys.length} орчуулгын түлхүүр (${back.length} сэргээв)`);
    return;
  }

  const { data: products, error } = await db
    .from("products")
    .select("id, slug, notes_top, notes_heart, notes_base");
  if (error) throw error;
  const { data: translations, error: te } = await db
    .from("note_translations")
    .select("*");
  if (te) throw te;

  const changes = [];
  for (const p of products!) {
    const next: Partial<Record<Tier, string[]>> = {};
    for (const t of TIERS) {
      const n = normalizeNoteList(p[t] ?? []);
      if (JSON.stringify(n) !== JSON.stringify(p[t])) next[t] = n;
    }
    if (Object.keys(next).length) changes.push({ p, next });
  }
  for (const { p, next } of changes) {
    for (const t of Object.keys(next) as Tier[]) {
      console.log(`  ${p.slug} ${t}: ${p[t].join(", ")}\n${" ".repeat(p.slug.length + t.length + 4)}→ ${next[t]!.join(", ")}`);
    }
  }
  const existing = new Map(translations!.map((r) => [r.mn, r]));
  const upserts = Object.entries(TRANSLATIONS)
    .filter(([, v]) => v)
    .map(([mn, v]) => ({ mn, en: v!.en, is_abstract: v!.is_abstract ?? false }))
    .filter((r) => {
      const e = existing.get(r.mn);
      return !e || e.en !== r.en || e.is_abstract !== r.is_abstract;
    });
  const deletes = Object.entries(TRANSLATIONS)
    .filter(([mn, v]) => v === null && existing.has(mn))
    .map(([mn]) => mn);
  console.log(`\n${changes.length} бараа · орчуулга: ${upserts.length} бичих, ${deletes.length} устгах`);
  for (const u of upserts) console.log(`  + ${u.mn} = ${u.en}${u.is_abstract ? " (хийсвэр)" : ""}`);
  for (const d of deletes) console.log(`  - ${d}`);

  if (!apply) {
    console.log("\n--dry: юу ч бичээгүй. Бичих бол --apply");
    return;
  }
  if (!changes.length && !upserts.length && !deletes.length) return;
  if (fs.existsSync(backupPath)) {
    throw new Error(`${backupPath} аль хэдийн байна — эхний backup-ыг дарахгүйн тулд зогслоо`);
  }
  fs.writeFileSync(backupPath, JSON.stringify({ products, translations, changed: changes.map((c) => c.p.id) }, null, 1));
  console.log(`\nBackup: ${backupPath}`);
  for (const { p, next } of changes) {
    const { error } = await db.from("products").update(next).eq("id", p.id);
    if (error) throw new Error(`${p.slug}: ${error.message}`);
  }
  if (upserts.length) {
    const { error } = await db.from("note_translations").upsert(upserts, { onConflict: "mn" });
    if (error) throw error;
  }
  if (deletes.length) {
    const { error } = await db.from("note_translations").delete().in("mn", deletes);
    if (error) throw error;
  }
  console.log("Бичлээ.");
}

if (process.argv[1]?.endsWith("normalize-notes.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
