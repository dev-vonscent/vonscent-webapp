import { CARD_H, CARD_W, SAFE_AREAS, type CardSide } from "../../layout";

const LABELS: Record<string, string> = {
  logo: "Лого",
  amount: "Дүн",
  text: "Гарчиг",
  letter: "Нэр + мэндчилгээ",
  signature: "Илгээгч",
  footer: "Вэб",
};

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/**
 * Admin editor-ийн preview дээр давхарлах safe area (`SAFE_AREAS[side]`) —
 * оруулсан зургийн чимэглэл эдгээр хэсэгт орж байгаа эсэхийг шалгахад.
 * Зөвхөн admin DOM; PNG-д хамаагүй.
 */
export function GiftCardSafeAreas({ side }: { side: CardSide }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {Object.entries(SAFE_AREAS[side]).map(([key, r]) => (
        <div
          key={key}
          className="border-destructive bg-destructive/10 text-destructive absolute border border-dashed p-1 text-[10px] leading-none font-semibold"
          style={{
            left: pct(r.x, CARD_W),
            top: pct(r.y, CARD_H),
            width: pct(r.w, CARD_W),
            height: pct(r.h, CARD_H),
          }}
        >
          {LABELS[key] ?? key}
        </div>
      ))}
    </div>
  );
}
