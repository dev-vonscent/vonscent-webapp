/**
 * «Нэмэх» дарахад барааны зураг картаасаа сонголтын тавиур руу нисэх
 * animation.
 *
 * Зөвхөн БҮТЭЭГДЭХҮҮН (сав) нисдэг: хуулбарт картын фон, хүрээ, булан
 * байхгүй — cutout (тунгалаг) зураг дээр зөвхөн лонх харагдана; сүүдэр нь
 * `drop-shadow` тул савны хэлбэрийг дагана. Хайрцгийн байрлал, ХЭМЖЭЭг эх
 * зургаас тавиурын жижиг зургийн яг тэр хэмжээ рүү шилжүүлж, зураг дотроо
 * эх зургийн `object-fit`-ээр байрлана — кадр бүрт зөв харьцаатай.
 * Нисэх хооронд тавиурын жижиг зургийн ЗӨВХӨН зураг нуугдаж (фон нь
 * үлдэнэ), сав буух мөчид гарч ирнэ. Ингэснээр сүүлийн кадр жинхэнэ жижиг
 * зурагтай пиксел тутамд давхцаж, солигдох мөч анзаарагдахгүй. (Өмнө нь
 * 4:5 зургийг transform scale-ээр жижгэрүүлдэг байсан тул дөрвөлжин
 * жижиг зурагтай хэмжээ, байрлал, радиус нь зөрдөг байв.)
 *
 * Зөвхөн client дээр, хэрэглэгчийн үйлдлээр ажиллана — ISR render-т
 * нөлөөгүй. `prefers-reduced-motion` болон `animate` дэмжихгүй орчинд
 * (jsdom) юу ч хийхгүй. Нислэгийг `requestAnimationFrame`-ээр кадр тутам
 * тооцно — буух цэг нисэх хооронд хөдөлж болдог (доор).
 */
export function flyToTray(source: HTMLImageElement, target: HTMLElement) {
  if (typeof window === "undefined") return;
  if (typeof target.animate !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  // Буух цэг: товчны хүрээний ДОТОРХ зураг (байвал) — хүрээний 1px-ийг
  // оролцуулбал сүүлийн кадр бага зэрэг том гарна.
  const targetImg = target.querySelector("img");
  const from = source.getBoundingClientRect();
  const to = (targetImg ?? target).getBoundingClientRect();
  if (!from.width || !to.width) return;

  const sourceStyle = getComputedStyle(source);

  const ghost = document.createElement("div");
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    pointerEvents: "none",
    zIndex: "60",
    filter: "drop-shadow(0 10px 14px rgb(0 0 0 / 0.3))",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    willChange: "left, top, width, height",
  } satisfies Partial<CSSStyleDeclaration>);

  const img = document.createElement("img");
  img.src = source.currentSrc || source.src;
  img.alt = "";
  Object.assign(img.style, {
    width: "100%",
    height: "100%",
    display: "block",
    objectFit: sourceStyle.objectFit || "cover",
    objectPosition: sourceStyle.objectPosition,
  } satisfies Partial<CSSStyleDeclaration>);
  ghost.appendChild(img);
  document.body.appendChild(ghost);

  const hidden = targetImg ?? target;
  hidden.style.opacity = "0";
  // Хоосон нүд (фон) сонгох мөчид зөөлөн тодорч гарна — сав түүн рүү нисэнэ.
  if (targetImg) {
    target.animate(
      [
        { transform: "scale(0.6)", opacity: 0 },
        { transform: "scale(1)", opacity: 1 },
      ],
      { duration: 220, easing: "ease-out" },
    );
  }

  // Кадр бүрт буух цэгийг ДАХИН хэмжинэ. Эхний сонголтоор тавиур өндөрсөж,
  // хуудас scroll-оо тохируулахад толгой нуугдаж/гарч sticky тавиур
  // `top`-ийн transition-оор хөдөлдөг — эхэнд нэг удаа хэмжсэн байрлал руу
  // нисвэл хуулбар товчны орчимд бууж, жинхэнэ зураг дээр «үсэрдэг» байв.
  const lift = Math.min(80, Math.abs(to.top - from.top) * 0.25);
  const duration = 600;
  let start: number | null = null;
  let done = false;

  const frame = (now: number) => {
    if (done) return;
    // Нисэх үед сонголтоо хасвал буух газаргүй — шууд арилгана.
    if (!target.isConnected) return land();
    start ??= now;
    const t = Math.min(1, (now - start) / duration);
    const e = easeInOutCubic(t);
    const end = (targetImg ?? target).getBoundingClientRect();
    const w = lerp(from.width, end.width, e);
    const h = lerp(from.height, end.height, e);
    // Шулуун биш, бага зэрэг дээш нумарсан зам.
    const arc = Math.sin(Math.PI * t) * lift;
    Object.assign(ghost.style, {
      left: `${lerp(from.left, end.left, e)}px`,
      top: `${lerp(from.top, end.top, e) - arc}px`,
      width: `${w}px`,
      height: `${h}px`,
    });
    if (t < 1) requestAnimationFrame(frame);
    else land();
  };

  const land = () => {
    if (done) return;
    done = true;
    hidden.style.opacity = "";
    ghost.remove();
    target.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.08)" },
        { transform: "scale(1)" },
      ],
      { duration: 220, easing: "ease-out" },
    );
  };
  requestAnimationFrame(frame);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}
