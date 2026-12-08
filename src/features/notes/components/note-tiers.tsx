import Image from "next/image";

/**
 * Барааны хуудасны «Үнэрийн нот» — зурагтай chip (0208, туг `note_images`).
 *
 * Server component, JS-гүй: ISR хуудасны render тогтмол. Mobile-first:
 * гар утсанд давхаргын нэр дээрээ, chip нь доороо мөр мөрөөр урсана; `sm`-ээс
 * дээш нэр нь зүүн баганад. Зураг нь админ баталсан үед л (`images`); үгүй бол
 * нэрийн эхний үсэгтэй саарал дугуй — chip-ийн хэмжээ, мөрийн хэмнэл
 * хэвээр.
 *
 * Hover хийж болдог төхөөрөмжид (desktop) chip дээр очиход зураг томорч
 * харагдана. Мэдрэгч дэлгэцэд нуугдмал — товших нь юу ч хийхгүй тул chip нь
 * товч мэт харагдах ёсгүй: дэвсгэр, хүрээгүй «зураг + нэр» (хэмжээ сонгох
 * `bg-secondary` товчнуудаас ялгарна — critique 2026-12-08; сайт өөрөө
 * хүрээгүй, globals.css «No borders anywhere»).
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
  return (
    <div className="space-y-5 sm:space-y-4">
      {visible.map((tier) => (
        <div
          key={tier.label}
          className="grid gap-2 sm:grid-cols-[7rem_1fr] sm:gap-4"
        >
          <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase sm:pt-2.5">
            {tier.label}
          </h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {[...new Set(tier.notes)].map((note) => (
              <NoteChip key={note} name={note} src={images[note]} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function NoteChip({ name, src }: { name: string; src?: string }) {
  return (
    <li className="group relative flex min-h-9 cursor-default items-center gap-2 text-sm">
      {src ? (
        <>
          <Image
            src={src}
            alt=""
            width={30}
            height={30}
            // Hover-ийн 160px-тэй ижил `sizes` → нэг URL, нэг CDN request
            // (хоёр өөр хэмжээ бол desktop дээр chip бүр 2 хүсэлт).
            sizes="160px"
            className="bg-muted size-7.5 shrink-0 rounded-full object-cover"
          />
          {/* Томруулсан харагдац — зөвхөн hover-той төхөөрөмжид. */}
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden size-40 max-w-none -translate-x-1/2 [@media(hover:hover)]:block"
          >
            <Image
              src={src}
              alt=""
              width={160}
              height={160}
              sizes="160px"
              className="border-background size-40 scale-95 rounded-full border-4 object-cover opacity-0 shadow-lg transition duration-150 group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none"
            />
          </span>
        </>
      ) : (
        <span
          aria-hidden
          className="bg-muted text-muted-foreground flex size-7.5 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
        >
          {name.charAt(0)}
        </span>
      )}
      <span>{name}</span>
    </li>
  );
}
