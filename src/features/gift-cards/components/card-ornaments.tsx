import type { ReactNode } from "react";
import type { GiftCardDesign } from "../types";
import { FRONT_LAYOUT as L, ornamentColor, type CardUnit } from "../layout";

/**
 * Дэвсгэр зураггүй загварын чимэглэл — нүүрний баруун дунд хэсэгт медаль
 * (хоёр нимгэн тойрог) ба загварын id-д тохирох шугаман дүрс. Gradient-гүй,
 * зөвхөн stroke + жижиг дүүргэлт (design.md).
 *
 * `card-render.tsx`-ийн дүрмээр: DOM preview ба satori PNG хоёулаа ижил
 * inline SVG зурна (satori SVG-г resvg-ээр зурдаг — SVG дотор Fragment `<>` бүү хэрэглэ, `<g>`). Хэмжээ нь `u(px)`.
 * Шинэ загварт (id нь энд байхгүй) зөвхөн медаль + үнэртэний сав.
 *
 * Координат: viewBox `-200 -200 400 400`, төв нь `FRONT_LAYOUT.rings` (cx, cy).
 */

type Ink = { main: string; soft: string };
type Motif = (ink: Ink) => ReactNode;

const SW = 3; // үндсэн шугамын зузаан (1200px canvas)

const line = (color: string, width = SW) => ({
  fill: "none",
  stroke: color,
  strokeWidth: width,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

/** Дөрвөн хошуут гялбаа (хотгор талтай). */
function sparkle(x: number, y: number, r: number, color: string, key: string) {
  const k = r * 0.22;
  return (
    <path
      key={key}
      d={`M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`}
      fill={color}
    />
  );
}

function dot(x: number, y: number, r: number, color: string, key: string) {
  return <circle key={key} cx={x} cy={y} r={r} fill={color} />;
}

/** Cubic Bézier дээрх цэг ба шүргэгчийн өнцөг (градус). */
function cubicAt(
  p: readonly [number, number][],
  t: number,
): { x: number; y: number; deg: number } {
  const [a, b, c, d] = p as [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ];
  const mt = 1 - t;
  const x =
    mt ** 3 * a[0] +
    3 * mt ** 2 * t * b[0] +
    3 * mt * t ** 2 * c[0] +
    t ** 3 * d[0];
  const y =
    mt ** 3 * a[1] +
    3 * mt ** 2 * t * b[1] +
    3 * mt * t ** 2 * c[1] +
    t ** 3 * d[1];
  const dx =
    3 * mt ** 2 * (b[0] - a[0]) +
    6 * mt * t * (c[0] - b[0]) +
    3 * t ** 2 * (d[0] - c[0]);
  const dy =
    3 * mt ** 2 * (b[1] - a[1]) +
    6 * mt * t * (c[1] - b[1]) +
    3 * t ** 2 * (d[1] - c[1]);
  return { x, y, deg: (Math.atan2(dy, dx) * 180) / Math.PI };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Үндсэн / шинэ загвар — үнэртэний сав. */
const bottle: Motif = ({ main, soft }) => (
  <g>
    <rect x={-17} y={-94} width={34} height={24} rx={5} {...line(main)} />
    <path d="M-8 -70V-58M8 -70V-58" {...line(main)} />
    <rect x={-56} y={-58} width={112} height={138} rx={24} {...line(main)} />
    <rect x={-32} y={-4} width={64} height={42} rx={5} {...line(soft, 2)} />
    {sparkle(76, -82, 14, main, "s1")}
    {sparkle(98, -50, 7, soft, "s2")}
  </g>
);

/** Төрсөн өдөр — гурван бөмбөлөг. */
const balloons: Motif = ({ main, soft }) => {
  const items = [
    { x: -46, y: -38, rx: 30, ry: 37 },
    { x: 0, y: -66, rx: 32, ry: 40 },
    { x: 48, y: -32, rx: 29, ry: 36 },
  ];
  return (
    <g>
      {items.map(({ x, y, rx, ry }, i) => {
        const by = y + ry;
        return (
          <g key={i}>
            <ellipse cx={x} cy={y} rx={rx} ry={ry} {...line(main)} />
            <path
              d={`M${x - 5} ${by + 7}L${x} ${by}L${x + 5} ${by + 7}Z`}
              {...line(main, 2)}
            />
            <path
              d={`M${x} ${by + 7}C${x + 10} ${by + 34} ${r2(x * 0.35 - 10)} 62 0 100`}
              {...line(soft, 2)}
            />
            <path
              d={`M${r2(x - rx * 0.5)} ${r2(y - ry * 0.35)}Q${r2(x - rx * 0.45)} ${r2(y - ry * 0.7)} ${r2(x - rx * 0.1)} ${r2(y - ry * 0.8)}`}
              {...line(soft, 2)}
            />
          </g>
        );
      })}
      {sparkle(-98, -96, 10, main, "s1")}
      {sparkle(100, -92, 12, main, "s2")}
      {dot(-104, 22, 4, soft, "d1")}
      {dot(104, 34, 4, soft, "d2")}
      {dot(-78, 70, 3, soft, "d3")}
      {dot(82, 78, 3, soft, "d4")}
    </g>
  );
};

const HEART =
  "M0 28C-36 4 -56 -14 -48 -36C-40 -58 -12 -60 0 -38C12 -60 40 -58 48 -36C56 -14 36 4 0 28Z";

/** Хайртай хүндээ — хоёр зүрх. */
const hearts: Motif = ({ main, soft }) => (
  <g>
    <path
      d={HEART}
      transform="translate(-8 22) scale(1.45)"
      {...line(main, SW / 1.45)}
    />
    <path
      d={HEART}
      transform="translate(70 -62) scale(0.62)"
      {...line(soft, 2 / 0.62)}
    />
    {sparkle(-86, -78, 10, main, "s1")}
    {dot(92, 18, 4, soft, "d1")}
  </g>
);

const LEAF = "M0 0C11 -14 11 -32 0 -46C-11 -32 -11 -14 0 0Z";
const BRANCH: readonly [number, number][] = [
  [-74, 96],
  [-30, 40],
  [8, -18],
  [62, -96],
];

/** Баярлалаа — навчтай мөчир. */
const branch: Motif = ({ main, soft }) => {
  const leaves = [0.22, 0.38, 0.54, 0.7, 0.86].map((t, i) => {
    const p = cubicAt(BRANCH, t);
    // Навч нь мөчрөөс ±55°, ээлжлэн.
    const side = i % 2 === 0 ? -1 : 1;
    const rot = p.deg + 90 + side * 55;
    return (
      <path
        key={`l${i}`}
        d={LEAF}
        transform={`translate(${r2(p.x)} ${r2(p.y)}) rotate(${r2(rot)})`}
        {...line(main)}
      />
    );
  });
  const tip = cubicAt(BRANCH, 1);
  return (
    <g>
      <path
        d={`M${BRANCH[0].join(" ")}C${BRANCH.slice(1).flat().join(" ")}`}
        {...line(main)}
      />
      {leaves}
      <path
        d={LEAF}
        transform={`translate(${tip.x} ${tip.y}) rotate(${r2(tip.deg + 90)})`}
        {...line(main)}
      />
      {sparkle(78, 48, 10, soft, "s1")}
      {dot(-96, -40, 4, soft, "d1")}
    </g>
  );
};

const TULIP =
  "M-22 -12C-25 16 -13 30 0 30C13 30 25 16 22 -12L11 1L0 -18L-11 1Z";

/** 3-р сарын 8 — гурван алтанзул. */
const tulips: Motif = ({ main, soft }) => {
  const heads = [
    { x: -50, y: -20, rot: -16 },
    { x: 50, y: -14, rot: 16 },
    { x: 0, y: -54, rot: 0 },
  ];
  return (
    <g>
      {heads.map(({ x, y, rot }, i) => {
        // Толгойн ёроол (0, 30)-ыг эргүүлсэн байрлал.
        const rad = (rot * Math.PI) / 180;
        const bx = r2(x - 30 * Math.sin(rad));
        const by = r2(y + 30 * Math.cos(rad));
        return (
          <g key={i}>
            <path
              d={`M${bx} ${by}C${r2(bx * 0.8)} ${r2(by + 40)} ${r2(bx * 0.2)} 70 0 100`}
              {...line(soft, 2)}
            />
            <path
              d={TULIP}
              transform={`translate(${x} ${y}) rotate(${rot})`}
              {...line(main)}
            />
          </g>
        );
      })}
      <path
        d="M0 100C-30 84 -46 62 -48 40C-26 50 -10 70 0 100Z"
        {...line(main, 2)}
      />
      <path d="M0 100C28 86 42 66 44 46C24 56 8 74 0 100Z" {...line(main, 2)} />
      {sparkle(-96, -88, 10, main, "s1")}
      {dot(96, -82, 4, soft, "d1")}
    </g>
  );
};

/** Шинэ жил — цасан ширхэг. */
const snowflake: Motif = ({ main, soft }) => (
  <g>
    {[0, 60, 120, 180, 240, 300].map((deg) => (
      <path
        key={deg}
        d="M0 -16V-98M0 -66L-20 -84M0 -66L20 -84M0 -38L-13 -51M0 -38L13 -51"
        transform={`rotate(${deg})`}
        {...line(main)}
      />
    ))}
    <circle r={9} {...line(main)} />
    {sparkle(102, -96, 12, main, "s1")}
    {sparkle(-104, 92, 9, soft, "s2")}
    {dot(-100, -100, 4, soft, "d1")}
    {dot(108, 84, 3, soft, "d2")}
  </g>
);

/** Хоёр тойргийн огтлолцлын цэгүүд (сарны хавирган дүрс). */
function circleIntersections(
  r1: number,
  cx: number,
  cy: number,
  r2_: number,
): [[number, number], [number, number]] {
  const d = Math.hypot(cx, cy);
  const a = (r1 * r1 - r2_ * r2_ + d * d) / (2 * d);
  const h = Math.sqrt(r1 * r1 - a * a);
  const mx = (a * cx) / d;
  const my = (a * cy) / d;
  return [
    [r2(mx + (h * cy) / d), r2(my - (h * cx) / d)],
    [r2(mx - (h * cy) / d), r2(my + (h * cx) / d)],
  ];
}

const MOON = { r: 82, cx: 34, cy: -22, cr: 70 } as const;
const [MOON_A, MOON_B] = circleIntersections(MOON.r, MOON.cx, MOON.cy, MOON.cr);

/** Цагаан сар — хавирган сар ба одод. */
const crescent: Motif = ({ main, soft }) => (
  <g>
    <path
      d={`M${MOON_A.join(" ")}A${MOON.r} ${MOON.r} 0 1 0 ${MOON_B.join(" ")}A${MOON.cr} ${MOON.cr} 0 1 1 ${MOON_A.join(" ")}Z`}
      transform="translate(-14 8)"
      {...line(main)}
    />
    {sparkle(64, -36, 16, main, "s1")}
    {sparkle(96, 22, 9, main, "s2")}
    {dot(-92, -88, 4, soft, "d1")}
    {dot(100, -92, 3, soft, "d2")}
  </g>
);

/** Багшийн баяр — нээлттэй ном. */
const book: Motif = ({ main, soft }) => (
  <g>
    <path
      d="M0 -24C-28 -40 -62 -42 -90 -30V60C-62 48 -28 50 0 66C28 50 62 48 90 60V-30C62 -42 28 -40 0 -24Z"
      {...line(main)}
    />
    <path d="M0 -24V66" {...line(main)} />
    {[-2, 20, 42].map((y) => (
      <g key={y}>
        <path
          d={`M-72 ${y - 6}C-54 ${y - 14} -32 ${y - 14} -16 ${y - 6}`}
          {...line(soft, 2)}
        />
        <path
          d={`M16 ${y - 6}C32 ${y - 14} 54 ${y - 14} 72 ${y - 6}`}
          {...line(soft, 2)}
        />
      </g>
    ))}
    {sparkle(0, -78, 16, main, "s1")}
    {sparkle(-50, -92, 7, soft, "s2")}
    {sparkle(52, -90, 7, soft, "s3")}
  </g>
);

/** Загварын id → дүрс (0179-ийн 8 загвар). */
export const DESIGN_MOTIFS: Record<string, Motif> = {
  classic: bottle,
  birthday: balloons,
  love: hearts,
  "thank-you": branch,
  "march-8": tulips,
  "new-year": snowflake,
  "tsagaan-sar": crescent,
  teacher: book,
};

export function GiftCardOrnament({
  design,
  u,
}: {
  design: GiftCardDesign;
  u: CardUnit;
}) {
  const R = L.rings;
  const box = 2 * (R.outer.r + R.outer.stroke + 8);
  const ink: Ink = { main: ornamentColor(design), soft: design.mutedColor };
  const motif = DESIGN_MOTIFS[design.id] ?? bottle;
  return (
    <div
      style={{
        position: "absolute",
        left: u(R.cx - box / 2),
        top: u(R.cy - box / 2),
        width: u(box),
        height: u(box),
        display: "flex",
      }}
    >
      <svg
        viewBox={`${-box / 2} ${-box / 2} ${box} ${box}`}
        width="100%"
        height="100%"
        style={{ width: "100%", height: "100%" }}
      >
        <circle
          r={R.outer.r}
          {...line(design.mutedColor, R.outer.stroke)}
          opacity={R.outer.opacity}
        />
        <circle r={R.inner.r} {...line(ink.main, R.inner.stroke)} />
        {motif(ink)}
      </svg>
    </div>
  );
}
