"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConcentrationSelect } from "@/features/admin/components/concentration-select";
import { MeterInput } from "@/features/admin/components/meter-input";
import { MultiCheck } from "@/features/admin/components/multi-check";
import {
  NoteCheckPanel,
  replaceNoteInText,
} from "@/features/admin/components/note-check-panel";
import { TipLabel } from "@/features/admin/components/tip-label";
import {
  GENDERS,
  GENDER_LABEL,
  SEASONS,
  SEASON_LABEL,
  SILLAGES,
  SILLAGE_LABEL,
  type Season,
} from "@/lib/constants";
import type { ConcentrationOption, ScentFamilyOption } from "@/lib/types";
import { splitNotes } from "../../lib/scent";
import type { ScentDraft } from "./extra-draft";

/** Олон сонголт; «Бүх улирал» нь бусдыг солино (барааны маягттай ижил). */
function toggle<T extends string>(list: T[], value: T, exclusive?: T): T[] {
  if (list.includes(value)) return list.filter((x) => x !== value);
  if (exclusive !== undefined) {
    if (value === exclusive) return [exclusive];
    return [...list.filter((x) => x !== exclusive), value];
  }
  return [...list, value];
}

/**
 * Каталогт байхгүй бүтэн үнэртэн (0230): дэлгүүрийн «Үнэртний мэдээлэл» ба
 * «Үнэрийн нот»-ыг бөглөх хоёр карт. Талбар, шошго нь үнэртний (декант)
 * маягттай ижил — админ хоёр өөр хэлбэр сурахгүй. Брэнд нь нэрийн хажууд
 * (`ExtraForm`) тул энд байхгүй.
 */
export function SealedScentFields({
  value,
  onChange,
  concentrations,
  families,
  errors,
}: {
  value: ScentDraft;
  onChange: (patch: Partial<ScentDraft>) => void;
  concentrations: ConcentrationOption[];
  families: ScentFamilyOption[];
  errors: Record<string, string>;
}) {
  const allNotes = [
    ...splitNotes(value.notesTop),
    ...splitNotes(value.notesHeart),
    ...splitNotes(value.notesBase),
  ];

  return (
    <>
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <h2 className="font-medium">Үнэртний мэдээлэл</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Төрөл">
              <ConcentrationSelect
                options={concentrations}
                value={value.concentration}
                onChange={(concentration) => onChange({ concentration })}
              />
            </Field>
            <Field label="Хүйс">
              <Select
                value={value.gender}
                onValueChange={(v) =>
                  onChange({ gender: v as ScentDraft["gender"] })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GENDERS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {GENDER_LABEL[g]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={
                <TipLabel tip="Ж: «4-6 цаг», «8+ цаг». Хоосон бол дэлгүүрт харагдахгүй.">
                  Үнэр барилт
                </TipLabel>
              }
            >
              <Input
                value={value.longevity}
                maxLength={60}
                placeholder="4-6 цаг"
                onChange={(e) => onChange({ longevity: e.target.value })}
              />
            </Field>
            <Field
              label={
                <TipLabel tip="Арьснаас хэр хол мэдрэгдэх — метрээр. Хоосон бол дэлгүүрт харагдахгүй.">
                  Үнэр тархах зай
                </TipLabel>
              }
            >
              <MeterInput
                value={value.projection}
                onChange={(projection) => onChange({ projection })}
              />
            </Field>
            <Field label="Үнэрийн мөр">
              <Select
                value={value.sillage}
                onValueChange={(v) =>
                  onChange({ sillage: v as ScentDraft["sillage"] })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SILLAGES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SILLAGE_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Гарал үүсэл (улс)">
              <Input
                value={value.originCountry}
                maxLength={60}
                placeholder="Франц"
                onChange={(e) => onChange({ originCountry: e.target.value })}
              />
            </Field>
            <Field label="Гарсан он" error={errors["scent.releaseYear"]}>
              <Input
                inputMode="numeric"
                autoComplete="off"
                value={value.releaseYear}
                maxLength={4}
                placeholder="2023"
                className="max-w-32 tabular-nums"
                onChange={(e) => onChange({ releaseYear: e.target.value })}
              />
            </Field>
          </div>
          <MultiCheck
            label="Үнэрийн төрөл"
            options={families.map((f) => ({ value: f.slug, label: f.label }))}
            selected={value.scentFamilies}
            onToggle={(v) =>
              onChange({ scentFamilies: toggle(value.scentFamilies, v) })
            }
            empty="Каталог → Үнэрийн төрөл хэсэгт эхлээд төрөл нэмнэ үү."
          />
          <MultiCheck
            label="Улирал"
            options={SEASONS.map((s) => ({ value: s, label: SEASON_LABEL[s] }))}
            selected={value.seasons}
            onToggle={(v) =>
              onChange({
                seasons: toggle<Season>(value.seasons, v as Season, "all"),
              })
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="space-y-1">
            <h2 className="font-medium">Үнэрийн нот</h2>
            <p className="text-muted-foreground text-xs">
              Таслалаар тусгаарлана. Толь бичигт байгаа нот дэлгүүрт зурагтай
              гарна.
            </p>
          </div>
          <Field label="Дээд нот">
            <Input
              value={value.notesTop}
              placeholder="Бергамот, Нимбэг"
              onChange={(e) => onChange({ notesTop: e.target.value })}
            />
          </Field>
          <Field label="Зүрх нот">
            <Input
              value={value.notesHeart}
              placeholder="Кардамон, Пачули"
              onChange={(e) => onChange({ notesHeart: e.target.value })}
            />
          </Field>
          <Field label="Суурь нот">
            <Input
              value={value.notesBase}
              placeholder="Амброксан, Мускус"
              onChange={(e) => onChange({ notesBase: e.target.value })}
            />
          </Field>
          <NoteCheckPanel
            notes={allNotes}
            onReplace={(from, to) =>
              onChange({
                notesTop: replaceNoteInText(value.notesTop, from, to),
                notesHeart: replaceNoteInText(value.notesHeart, from, to),
                notesBase: replaceNoteInText(value.notesBase, from, to),
              })
            }
          />
        </CardContent>
      </Card>
    </>
  );
}
