/**
 * Хоосон шилний нөхцөл (2026-12) — админ тайлбар бичихийн оронд гурван
 * сонголт чагтална. `extra_products.attrs`-д (`cap_missing`, `scratched`,
 * `boxed`) хадгалагдана; schema-д багана нэмэхгүй.
 *
 * Дэлгүүрт ЗӨВХӨН хэвийн бус нь харагдана: таг байх, сэвгүй байх нь
 * хэвийн тул «Тагтай», «Сэвгүй» гэж бичихгүй. Хайрцаг хоосон шилэнд ердөө
 * байдаггүй тул байвал л «Хайрцагтай».
 */
export interface BottleCondition {
  capMissing: boolean;
  scratched: boolean;
  boxed: boolean;
}

export const NORMAL_CONDITION: BottleCondition = {
  capMissing: false,
  scratched: false,
  boxed: false,
};

/** Админы чагт — шошго нь хэвийн бус төлөв (чагтлахад тэр нь харагдана). */
export const CONDITION_FIELDS: readonly {
  key: keyof BottleCondition;
  label: string;
  hint: string;
}[] = [
  { key: "capMissing", label: "Таггүй", hint: "Таг нь алга." },
  { key: "scratched", label: "Сэвтэй", hint: "Шил эсвэл шошгон дээр сэв бий." },
  { key: "boxed", label: "Хайрцагтай", hint: "Анхны хайрцагтайгаа." },
];

type Attrs = Record<string, unknown> | null | undefined;

export function conditionFromAttrs(attrs: Attrs): BottleCondition {
  return {
    capMissing: attrs?.cap_missing === true,
    scratched: attrs?.scratched === true,
    boxed: attrs?.boxed === true,
  };
}

/** Зөвхөн `true` түлхүүр — хэвийн шилний attrs хоосон хэвээр. */
export function conditionToAttrs(
  c: BottleCondition | undefined,
): Record<string, true> {
  const out: Record<string, true> = {};
  if (c?.capMissing) out.cap_missing = true;
  if (c?.scratched) out.scratched = true;
  if (c?.boxed) out.boxed = true;
  return out;
}

/**
 * Дэлгүүрт харагдах шошго, дараалал: эхлээд давуу тал («Хайрцагтай»),
 * дараа нь дутагдал. Хэвийн шилэнд хоосон.
 */
export function conditionBadges(c: BottleCondition | null | undefined): {
  label: string;
  tone: "plus" | "minus";
}[] {
  if (!c) return [];
  return [
    ...(c.boxed ? [{ label: "Хайрцагтай", tone: "plus" as const }] : []),
    ...(c.capMissing ? [{ label: "Таггүй", tone: "minus" as const }] : []),
    ...(c.scratched ? [{ label: "Сэвтэй", tone: "minus" as const }] : []),
  ];
}
