import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatPhone } from "@/lib/format";
import type { AddressRow } from "@/db/types";
import type { TasteProfile } from "@/features/admin/lib/customer-summary";

/**
 * «Юунд дуртай вэ» — оператор зөвлөгөө өгөх, бэлэг санал болгоход. Төлсөн
 * захиалгын үнэртний мөрөөс (бэлэг/sample-гүй).
 */
export function TasteCard({
  taste,
  className,
}: {
  taste: TasteProfile;
  className?: string;
}) {
  if (taste.decants === 0) return null;
  const maxSize = Math.max(...taste.sizes.map((s) => s.count));
  return (
    <Card className={className}>
      <CardContent className="space-y-4 p-5 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-medium">Амтын профайл</h2>
          <span className="text-muted-foreground text-xs tabular-nums">
            {taste.decants} декант
            {taste.bundles > 0 && ` · ${taste.bundles} багц`}
          </span>
        </div>

        <div>
          <h3 className="text-muted-foreground mb-1.5 text-xs">Брэнд</h3>
          <div className="flex flex-wrap gap-1.5">
            {taste.brands.map((b) => (
              <Badge key={b.name} variant="secondary">
                {b.name}
                <span className="text-muted-foreground ml-1 tabular-nums">
                  {b.count}
                </span>
              </Badge>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-muted-foreground mb-1.5 text-xs">Хэмжээ</h3>
          <dl className="space-y-1">
            {taste.sizes.map((s) => (
              <div
                key={s.ml}
                className="grid grid-cols-[3rem_1fr_2rem] items-center gap-2 text-xs"
              >
                <dt className="tabular-nums">{s.ml}ml</dt>
                <dd
                  className="bg-secondary h-1.5 overflow-hidden rounded-full"
                  aria-hidden
                >
                  <span
                    className="bg-foreground/60 block h-full rounded-full"
                    style={{ width: `${(s.count / maxSize) * 100}%` }}
                  />
                </dd>
                <dd className="text-muted-foreground text-right tabular-nums">
                  {s.count}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {taste.products.length > 0 && (
          <div>
            <h3 className="text-muted-foreground mb-1.5 text-xs">
              Давтан авсан
            </h3>
            <ul className="space-y-0.5">
              {taste.products.map((p) => (
                <li
                  key={`${p.brand}-${p.name}`}
                  className="flex justify-between gap-3"
                >
                  <span className="min-w-0 truncate">
                    {p.brand} · {p.name}
                  </span>
                  <span className="text-muted-foreground shrink-0 tabular-nums">
                    ×{p.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AddressesCard({
  addresses,
  failed,
  className,
}: {
  addresses: AddressRow[];
  failed?: boolean;
  className?: string;
}) {
  if (failed)
    return (
      <Card className={className}>
        <CardContent className="p-5 text-sm">
          <h2 className="mb-2 font-medium">Хадгалсан хаяг</h2>
          <p role="alert" className="text-destructive">
            Хаягийг ачаалж чадсангүй. Хуудсыг дахин ачаална уу.
          </p>
        </CardContent>
      </Card>
    );
  if (addresses.length === 0) return null;
  return (
    <Card className={className}>
      <CardContent className="p-5 text-sm">
        <h2 className="mb-2 font-medium">
          Хадгалсан хаяг ({addresses.length})
        </h2>
        <ul className="hairline-divide">
          {addresses.map((a) => (
            <li key={a.id} className="space-y-0.5 py-2">
              <p className="flex items-center gap-2">
                <span className="font-medium">{a.label || "Хаяг"}</span>
                {a.is_default && <Badge variant="secondary">Үндсэн</Badge>}
              </p>
              <p className="wrap-anywhere">
                {[a.city, a.district, a.detail].filter(Boolean).join(", ")}
              </p>
              <p className="text-muted-foreground text-xs">
                {a.recipient}
                {a.phone && ` · ${formatPhone(a.phone)}`}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
