import Image from "next/image";

/**
 * Барааны хуудасны «Үнэрийн нот» — зурагтай нот (0208, туг `note_images`).
 *
 * Server component, JS-гүй: ISR хуудасны render тогтмол.
 *
 * Тэгш багана (2026-12-08 хэрэглэгчийн санал): нот бүр ижил өргөнтэй нүдэнд,
 * баганын тоог хэсгийн өөрийн өргөнөөр (container query) — 32rem-ээс нарийн
 * бол 2, өргөн бол 3. Ингэснээр mobile болон lg-ийн хоёр баганат layout дээр
 * шахагдахгүй, зураг/нэр нь давхарга хооронд босоо шугамаар таарна. Урт нэр
 * («Карамельдсэн кофены үр») 3 мөр хүртэл. Давхарга бүр зөөлөн дэвсгэртэй
 * самбар (сайт хүрээгүй — globals.css «No borders anywhere»); нот нь товч
 * биш тул дэвсгэр, hover-гүй «зураг + нэр».
 *
 * Ганц давхаргатай үед (Another 13, Pacific Chill г.м. — үйлдвэрлэгч нотоо
 * давхаргаар хуваагаагүй) гарчиг гаргахгүй: «Зүрх нот» гэх нь худал.
 *
 * Hover хийж болдог төхөөрөмжид зураг дээр очиход 96px болж томорно.
 * Зураггүй (батлагдаагүй) нот эхний үсэгтэй дугуйгаар.
 */
export function NoteTiers({
  tiers,
  images,
}: {
  tiers: { label: string; notes: string[] }[];
  images: Record<string, string>;
}) {
  const visible = tiers.filter((t) => t.notes.length > 0);
  if (visible.length === 0) return null;
  const labelled = visible.length > 1;
  return (
    <div className="@container space-y-3">
      {visible.map((tier) => (
        <section
          key={tier.label}
          className="bg-secondary/60 rounded-2xl p-3.5 sm:p-4"
        >
          {labelled && (
            <h3 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wide uppercase">
              {tier.label}
            </h3>
          )}
          <ul className="grid grid-cols-2 gap-3 @lg:grid-cols-3">
            {[...new Set(tier.notes)].map((note) => (
              <NoteItem key={note} name={note} src={images[note]} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function NoteItem({ name, src }: { name: string; src?: string }) {
  return (
    <li className="flex min-w-0 items-center gap-2 sm:gap-2.5">
      {src ? (
        <span className="group relative shrink-0">
          <Image
            src={src}
            alt=""
            width={40}
            height={40}
            // Hover-ийн 96px-тэй ижил `sizes` → нэг URL, нэг CDN request.
            sizes="96px"
            className="bg-muted ring-background size-9 rounded-full object-cover ring-2 sm:size-10"
          />
          {/* Томруулсан харагдац — зөвхөн hover-той төхөөрөмжид. */}
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden size-24 max-w-none -translate-x-1/2 [@media(hover:hover)]:block"
          >
            <Image
              src={src}
              alt=""
              width={96}
              height={96}
              sizes="96px"
              className="border-background size-24 scale-95 rounded-full border-3 object-cover opacity-0 shadow-lg transition duration-150 group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none"
            />
          </span>
        </span>
      ) : (
        <span
          aria-hidden
          className="bg-muted text-muted-foreground ring-background flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ring-2 sm:size-10"
        >
          {name.charAt(0)}
        </span>
      )}
      <span className="line-clamp-3 min-w-0 text-sm/tight wrap-break-word">
        {name}
      </span>
    </li>
  );
}
