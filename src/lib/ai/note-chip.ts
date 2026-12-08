import { NOTE_GRID, NOTE_GRID_CELLS } from "@/lib/constants";

/**
 * Нотын chip зураг (0208, туг `note_images`): нэг орцны ойрын зураг, барааны
 * хуудсанд дугуйгаар тайрагдаж нотын нэрний өмнө гарна.
 *
 * `gpt-image-2.6-sunburst` нь 1024px-ээс бага зураг үүсгэдэггүй, харин chip нь
 * ердөө 36px. Тиймээс нэг 1024px зураг дээр 9 нотыг **3×3 тороор** зуруулж,
 * 9 хэсэгт хайчилна: нэг дуудлагын үнээр 9 зураг, бүгд нэг гэрэлтүүлэг,
 * нэг хэв маягтай гарна. `quality: low` хангалттай (chip-ийн хэмжээнд ялгаа
 * харагдахгүй, токен ~45% бага).
 *
 * Batch script (`scripts/note-chips.ts`) болон админы route хоёулаа ашигладаг
 * тул `server-only` / env импортлохгүй — түлхүүрийг дуудагч өгнө.
 *
 * `sharp`-ийг ЗӨВХӨН хайчлах үед ачаална (lazy): энэ модуль `features/notes/
 * server.ts`-ээр дамжин барааны хуудас руу ордог бөгөөд native модуль
 * import-ийн үед унавал дэлгүүрийн хуудас бүхэлдээ унана
 * (`lib/storage/process-image.ts`-ийн `loadSharp`-ийн шалтгаантай ижил).
 */

async function loadSharp() {
  return (await import("sharp")).default;
}

export const NOTE_CHIP_MODEL = "gpt-image-2.6-sunburst";
/** Хадгалах хэмжээ: hover-ийн томруулсан харагдац (160px) × 2. */
export const NOTE_CHIP_PX = 320;
const SOURCE_PX = 1024;

/**
 * Хийсвэр нотын (зурагдах биет байхгүй) дүрслэл, англи нэрээр. Админ нот бүрт
 * `notes.visual`-аар дарж бичиж болно; энэ нь анхны утга.
 */
export const ABSTRACT_NOTE_VISUALS: Record<string, string> = {
  musk: "soft fluffy white cotton fibers",
  "white musk": "soft white cotton bolls and pale feathers",
  woods: "stacked cut logs of pale and dark wood",
  "woody notes": "stacked cut logs of pale and dark wood",
  ambergris: "a smooth weathered grey-white lump of ambergris on wet sand",
  ambroxan: "smooth grey and blue sea pebbles",
  ambrox: "smooth grey and blue sea pebbles",
  ambrofix: "smooth warm-toned beach pebbles",
  amberwood: "glowing amber resin on a piece of dark wood",
  aldehydes: "sparkling champagne bubbles rising in clear liquid",
  "marine notes": "clear turquoise sea water with a breaking wave",
  "ozonic notes": "fresh blue sky with soft white clouds",
  "mineral notes": "wet grey slate stones",
  "mineral amber": "golden amber crystals on grey mineral rock",
  "cashmere wood": "soft beige cashmere fabric folds on pale wood",
  clearwood: "pale smooth patchouli wood shavings",
  "clearwood™": "pale smooth patchouli wood shavings",
  citrus: "a mix of sliced lemon, orange and lime",
  "citrus notes": "a mix of sliced lemon, orange and lime",
  "amber notes": "glowing golden amber resin chunks",
  "oriental woods": "dark resinous agarwood chips with spices",
  vanillin: "white vanillin crystals next to a vanilla pod",
  ambermax: "warm golden amber crystals",
  "helvetolide®": "soft white musk powder and cotton",
  "akigalawood®": "dark patchouli leaves on cut wood",
  orcanox: "smooth sea-washed grey stones",
  "georgywood®": "pale blond wood shavings",
  "powdery notes": "soft pale pink face powder with a powder puff",
};

/** Нотыг зурахад өгөх тайлбар: админы `visual` → хийсвэрийн анхны утга → англи нэр. */
export function noteSubject(note: { name_en: string; visual: string }): string {
  if (note.visual) return note.visual;
  return ABSTRACT_NOTE_VISUALS[note.name_en.toLowerCase()] ?? note.name_en;
}

export function buildNoteGridPrompt(subjects: string[]): string {
  // 9-өөс цөөн нот үед ч тор 3×3 хэвээр байх ёстой (хайчлалт 3×3-аар):
  // үлдсэн нүдийг хоосон цагаан гэж заана — эс бөгөөс загвар 2×2 зурж,
  // зураг өөр нотод оноогдоно.
  const cells = Array.from({ length: NOTE_GRID_CELLS }, (_, i) => {
    const where = `Cell ${i + 1} (row ${Math.floor(i / NOTE_GRID) + 1}, column ${(i % NOTE_GRID) + 1})`;
    return `${where}: ${subjects[i] ?? "an empty plain white square, nothing in it"}`;
  }).join("\n");
  return `A perfectly regular ${NOTE_GRID}x${NOTE_GRID} grid of ${NOTE_GRID_CELLS} separate square photographs, edge to edge, with thin pure white gutters between cells. Each cell is its own close-up macro photograph of a single perfume ingredient that fills its square, centered, natural soft daylight, rich true-to-life color, high detail, the same photographic style in every cell. Nothing crosses from one cell into another.
${cells}
No text, no labels, no numbers, no hands, no bottles.`;
}

/**
 * Торын цагаан зааглын байрлал (нэг тэнхлэгийн дагуу), пикселээр. Загвар
 * зааглыг яг 1/3, 2/3 дээр тавьдаггүй тул хүлээгдэж буй байрлалын ±6%-д
 * хамгийн цайвар мөр/баганыг хайна. Олдохгүй бол тэнцүү хуваана.
 */
function findGutters(
  brightness: Float64Array,
  size: number,
): number[] {
  const out: number[] = [];
  const win = Math.round(size * 0.06);
  for (let k = 1; k < NOTE_GRID; k++) {
    const expected = Math.round((size * k) / NOTE_GRID);
    let best = expected;
    let bestV = -1;
    for (let p = expected - win; p <= expected + win; p++) {
      if (p <= 0 || p >= size) continue;
      if (brightness[p] > bestV) {
        bestV = brightness[p];
        best = p;
      }
    }
    // 235 = бараг цагаан: зураг өөрөө цайвар бол (хөвөн) заагийг андуурч
    // болохгүй тул итгэл муутай үед тэнцүү хуваалт.
    out.push(bestV >= 235 ? best : expected);
  }
  return out;
}

/** Мөр (axis=y) эсвэл багана (axis=x) бүрийн дундаж гэрэлтэлт. */
function profile(
  data: Buffer,
  w: number,
  h: number,
  ch: number,
  axis: "x" | "y",
): Float64Array {
  const n = axis === "x" ? w : h;
  const out = new Float64Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * ch;
      const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
      out[axis === "x" ? x : y] += v;
    }
  }
  const len = axis === "x" ? h : w;
  for (let i = 0; i < n; i++) out[i] /= len;
  return out;
}

/**
 * 3×3 торыг `count` ширхэг дөрвөлжин webp (NOTE_CHIP_PX) болгон хайчилна.
 * Нүд бүрээс заагийн цагаан ирмэгийг хасахын тулд дотогш 3% тайрна.
 */
export async function sliceNoteGrid(
  grid: Buffer,
  count: number,
): Promise<Buffer[]> {
  const sharp = await loadSharp();
  const { data, info } = await sharp(grid)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;
  const xs = [0, ...findGutters(profile(data, w, h, ch, "x"), w), w];
  const ys = [0, ...findGutters(profile(data, w, h, ch, "y"), h), h];
  const out: Buffer[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % NOTE_GRID;
    const row = Math.floor(i / NOTE_GRID);
    const x0 = xs[col];
    const y0 = ys[row];
    const cw = xs[col + 1] - x0;
    const chh = ys[row + 1] - y0;
    const side = Math.min(cw, chh);
    const inset = Math.round(side * 0.03);
    const crop = side - inset * 2;
    out.push(
      await sharp(grid)
        .extract({
          left: x0 + Math.round((cw - side) / 2) + inset,
          top: y0 + Math.round((chh - side) / 2) + inset,
          width: crop,
          height: crop,
        })
        .resize(NOTE_CHIP_PX, NOTE_CHIP_PX)
        .webp({ quality: 80 })
        .toBuffer(),
    );
  }
  return out;
}

/**
 * Хамгийн ихдээ 9 нотын зургийг нэг дуудлагаар үүсгэнэ. Буцаах дараалал нь
 * `subjects`-ийнхтэй ижил. Алдааг (OpenAI-ийн мессежтэй) шиднэ.
 */
export async function generateNoteChips(
  apiKey: string,
  subjects: string[],
): Promise<Buffer[]> {
  if (subjects.length === 0) return [];
  if (subjects.length > NOTE_GRID_CELLS) {
    throw new Error(`Нэг удаад ${NOTE_GRID_CELLS}-аас олон нот болохгүй`);
  }
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: NOTE_CHIP_MODEL,
      prompt: buildNoteGridPrompt(subjects),
      size: `${SOURCE_PX}x${SOURCE_PX}`,
      quality: "low",
      output_format: "png",
      n: 1,
    }),
  });
  const json = (await res.json().catch(() => null)) as {
    data?: { b64_json?: string }[];
    error?: { message?: string };
  } | null;
  const b64 = json?.data?.[0]?.b64_json;
  if (!res.ok || !b64) {
    throw new Error(json?.error?.message || `OpenAI error (${res.status})`);
  }
  return sliceNoteGrid(Buffer.from(b64, "base64"), subjects.length);
}
