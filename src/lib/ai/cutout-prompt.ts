/**
 * Шинэ барааны cutout (feature flag `packshot_cutout`): лавлах зургаас савыг
 * ялгаж тунгалаг фон дээр гаргана. Өнцгийг ХАДГАЛНА — LV зэрэг брэнд тагны
 * логогоо харуулахаар дээрээс авдаг тул «front view» мөр санаатай алга.
 *
 * Хэмжээ, суурь, фоныг model биш `normalizePackshot()` шийднэ — prompt нь
 * зөвхөн «савыг бүтнээр нь, юу ч нэмэлгүй ялга».
 */
export const CUTOUT_PROMPT = `Input image 1: product photo of one perfume bottle.

Task: extract the perfume bottle and isolate it on a fully transparent background.

Preserve exactly: bottle shape and proportions, cap, glass colour, liquid colour, label, logo and every letter of text, and the camera angle and perspective of the reference. Do not rotate, straighten, re-angle, restyle or redraw the bottle.

Remove: everything that is not the bottle — background, surface, floor reflections, cast and contact shadows, props, boxes, other bottles.

Output: one complete bottle, not cropped, crisp silhouette, no halos or fringing. No shadow, no backdrop, no checkerboard, no added text.`;
