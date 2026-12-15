"use client";

import * as React from "react";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { toast } from "@/lib/toast";
import type { CustomTagOption } from "@/features/taxonomy/api";

/** «Модон, Амтлаг ; Цэцгэн» → ["Модон", "Амтлаг", "Цэцгэн"]. */
export function splitTagNames(text: string): string[] {
  return text
    .split(/[,，;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Нэрсийн жагсаалтыг pool-той тулгана: олдсон тагууд ба олдоогүй нэрс.
 * Том жижиг үсэг, илүү зай хамаагүй; давхар нэрийг нэг удаа тооцно.
 */
export function matchTagNames(
  names: string[],
  pool: CustomTagOption[],
): { found: CustomTagOption[]; missing: string[] } {
  const byName = new Map(pool.map((t) => [norm(t.name), t]));
  const found = new Map<string, CustomTagOption>();
  const missing: string[] = [];
  for (const name of names) {
    const tag = byName.get(norm(name));
    if (tag) found.set(tag.slug, tag);
    else if (!missing.some((m) => norm(m) === norm(name))) missing.push(name);
  }
  return { found: [...found.values()], missing };
}

/**
 * Олон тагийг нэг дор сонгох: дэлгэцэнд харагдах нэрсийг таслалаар
 * тусгаарлан paste хийгээд «Сонгох» дарна. Аль хэдийн сонгогдсоныг хөндөхгүй
 * (сонголтыг цуцлахгүй), олдоогүй нэрсийг харуулна.
 */
export function BulkTagSelect({
  pool,
  selected,
  onToggle,
}: {
  pool: CustomTagOption[];
  selected: string[];
  onToggle: (slug: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");

  const names = React.useMemo(() => splitTagNames(text), [text]);
  const { found, missing } = React.useMemo(
    () => matchTagNames(names, pool),
    [names, pool],
  );
  const toAdd = found.filter((t) => !selected.includes(t.slug));

  function apply() {
    for (const t of toAdd) onToggle(t.slug);
    toast.success(
      toAdd.length
        ? `${toAdd.length} таг сонгогдлоо.`
        : "Бүгд аль хэдийн сонгогдсон байна.",
    );
    setText("");
    setOpen(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <ClipboardList className="size-4" /> Жагсаалтаар сонгох
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setText("");
        }}
        title="Тагуудыг жагсаалтаар сонгох"
        description="Тагуудын нэрийг дэлгэцэнд харагдаж буйгаар нь таслалаар тусгаарлан бичнэ үү. Жишээ: Модон, Амтлаг, Өвлийн"
        footer={
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              Болих
            </Button>
            <Button type="button" onClick={apply} disabled={found.length === 0}>
              {toAdd.length ? `${toAdd.length} таг сонгох` : "Сонгох"}
            </Button>
          </div>
        }
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          placeholder="Модон, Амтлаг, Өвлийн, …"
          aria-label="Тагуудын нэрс"
          className="bg-secondary field-edge w-full rounded-md px-3 py-2 text-base md:text-sm"
        />
        {names.length > 0 && (
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">
              Олдсон: {found.length}
              {found.length > toAdd.length &&
                ` (үүнээс ${found.length - toAdd.length} нь аль хэдийн сонгогдсон)`}
            </p>
            {missing.length > 0 && (
              <p className="text-destructive">
                Олдоогүй ({missing.length}): {missing.join(", ")}. Нэрийг
                шалгах, эсвэл доорх «Таг нэмэх»-ээр шинээр үүсгэнэ үү.
              </p>
            )}
          </div>
        )}
      </ResponsiveDialog>
    </>
  );
}
