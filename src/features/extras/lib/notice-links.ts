/**
 * Анхааруулгын текст (санд, `extra_category_modes.notice`) доторх лавлах
 * сувгийг холбоос болгох (2026-12): «Facebook», «Instagram», «утас»,
 * «сайтын чат». Текст өөрөө санд энгийн мөр хэвээр — зөвхөн дэлгэцэнд.
 * Суваг бүрийн эхний тохиолдол л холбоос болно.
 */
export type NoticeChannel = "facebook" | "instagram" | "phone" | "chat";

export type NoticePart =
  | { kind: "text"; text: string }
  | { kind: "link"; channel: NoticeChannel; text: string };

// «сайтын чатаар» — дагавар нь холбоосын дотор (доогуур зураас тасрахгүй).
const PATTERN = /(Facebook|Instagram|утас(?=[\s,.]|$)|сайтын чат[а-яёөү]*)/g;

function channelOf(word: string): NoticeChannel {
  if (word === "Facebook") return "facebook";
  if (word === "Instagram") return "instagram";
  if (word === "утас") return "phone";
  return "chat";
}

export function splitNotice(
  text: string,
  available: ReadonlySet<NoticeChannel>,
): NoticePart[] {
  const parts: NoticePart[] = [];
  const used = new Set<NoticeChannel>();
  let last = 0;
  for (const m of text.matchAll(PATTERN)) {
    const channel = channelOf(m[0]);
    if (used.has(channel) || !available.has(channel)) continue;
    used.add(channel);
    if (m.index > last)
      parts.push({ kind: "text", text: text.slice(last, m.index) });
    parts.push({ kind: "link", channel, text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}
