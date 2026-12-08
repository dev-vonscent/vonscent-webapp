/**
 * Нотын зургийн prompt (0208, туг `note_images`) — client-д ч ажиллана
 * (sharp, env-гүй).
 *
 * Шинэ нотын зургийг админ өөрөө (ChatGPT г.м.) үүсгэж оруулдаг тул
 * «Нот шалгах» болон «Нотууд» хуудас энэ prompt-ийг хуулах товчоор өгнө.
 * Хэв маяг нь batch script-ийн 3×3 торынхтой ижил — шинэ зураг хуучнуудтайгаа
 * зэрэгцэхэд ялгарахгүй.
 */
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

/** Нэг нотын зургийн prompt — дөрвөлжин, дугуйгаар тайрахад ч уншигдана. */
export function buildNotePrompt(subject: string): string {
  return `A square close-up macro photograph of ${subject} — a single perfume ingredient that fills the frame, centered so it still reads when cropped to a circle. Natural soft daylight, rich true-to-life color, high detail. No text, no labels, no numbers, no hands, no bottles.`;
}

/**
 * «Нот шалгах»-ын prompt: англи нэр байхгүй үед ч хуулж болно — монгол
 * нэрийг өгч ChatGPT-ээр орчуулуулна (prompt хэзээ ч идэвхгүй болохгүй).
 */
export function notePromptFor(mn: string, en: string, visual = ""): string {
  const subject = noteSubject({ name_en: en.trim(), visual: visual.trim() });
  return buildNotePrompt(
    subject ||
      `the perfume ingredient whose Mongolian name is "${mn}" (translate it and show the real ingredient)`,
  );
}
