"use client";

import * as React from "react";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { adminFetch } from "@/features/admin/lib/mutate";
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
 * тусгаарлан paste хийгээд дарна. Байгаа таг сонгогдоно, байхгүй нэр шинэ таг
 * болж үүсээд мөн сонгогдоно. Аль хэдийн сонгогдсоныг хөндөхгүй.
 */
export function BulkTagSelect({
  pool,
  selected,
  onToggle,
  onCreated,
}: {
  pool: CustomTagOption[];
  selected: string[];
  onToggle: (slug: string) => void;
  /** Шинээр үүссэн таг — дуудагч pool-д нэмж, сонгоно. */
  onCreated: (tag: CustomTagOption) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string[]>([]);

  const names = React.useMemo(() => splitTagNames(text), [text]);
  const { found, missing } = React.useMemo(
    () => matchTagNames(names, pool),
    [names, pool],
  );
  const toAdd = found.filter((t) => !selected.includes(t.slug));
  const total = toAdd.length + missing.length;

  function close() {
    setOpen(false);
    setText("");
    setFailed([]);
  }

  async function apply() {
    if (busy) return;
    for (const t of toAdd) onToggle(t.slug);
    setBusy(true);
    const errors: string[] = [];
    let created = 0;
    try {
      // Дараалан: зэрэг илгээвэл slug нь давхцах хоёр нэр (Модон / модон)
      // хоёулаа 409 болж магадгүй.
      for (const name of missing) {
        const res = await adminFetch<{ tag?: CustomTagOption }>(
          "/api/admin/custom-tags",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          },
        );
        if (res.ok && res.data?.tag) {
          onCreated(res.data.tag);
          created++;
        } else {
          errors.push(name);
        }
      }
    } finally {
      setBusy(false);
    }
    const parts = [
      toAdd.length && `${toAdd.length} таг сонгогдлоо`,
      created && `${created} шинэ таг нэмэгдлээ`,
    ].filter(Boolean);
    if (parts.length) toast.success(`${parts.join(", ")}.`);
    if (errors.length) {
      // Үлдсэнийг нь засаж дахин оролдох боломжтой үлдээнэ.
      setText(errors.join(", "));
      setFailed(errors);
      return;
    }
    if (!parts.length) toast.success("Бүгд аль хэдийн сонгогдсон байна.");
    close();
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <ClipboardList className="size-4" /> Жагсаалтаар нэмэх
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={(o) => (o ? setOpen(true) : close())}
        title="Тагуудыг жагсаалтаар нэмэх"
        description="Тагуудын нэрийг дэлгэцэнд харагдаж буйгаар нь таслалаар тусгаарлан бичнэ үү. Байгаа таг сонгогдоно, байхгүй нь шинээр нэмэгдээд сонгогдоно. Жишээ: Модон, Амтлаг, Өвлийн"
        footer={
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={close}>
              Болих
            </Button>
            <LoadingButton
              type="button"
              loading={busy}
              onClick={apply}
              disabled={names.length === 0}
            >
              {total ? `${total} таг сонгох` : "Сонгох"}
            </LoadingButton>
          </div>
        }
      >
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setFailed([]);
          }}
          rows={5}
          placeholder="Модон, Амтлаг, Өвлийн, …"
          aria-label="Тагуудын нэрс"
          className="bg-secondary field-edge w-full rounded-md px-3 py-2 text-base md:text-sm"
        />
        {failed.length > 0 ? (
          <p role="alert" className="text-destructive text-sm">
            Эдгээрийг нэмж чадсангүй: {failed.join(", ")}. Ижил төстэй нэртэй
            таг байгаа эсэхийг шалгаад засна уу.
          </p>
        ) : (
          names.length > 0 && (
            <div className="space-y-2 text-sm">
              <p className="text-muted-foreground">
                Байгаа таг: {found.length}
                {found.length > toAdd.length &&
                  ` (үүнээс ${found.length - toAdd.length} нь аль хэдийн сонгогдсон)`}
              </p>
              {missing.length > 0 && (
                <p>
                  <span className="font-medium">
                    Шинээр нэмэгдэх ({missing.length}):
                  </span>{" "}
                  {missing.join(", ")}
                  <span className="text-muted-foreground block text-xs">
                    Үсгийн алдаатай бол шинэ таг болж үүсэх тул шалгана уу.
                  </span>
                </p>
              )}
            </div>
          )
        )}
      </ResponsiveDialog>
    </>
  );
}
