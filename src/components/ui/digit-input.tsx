"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Segmented digit input (OTP style). One invisible native input carries the
 * value — so the numeric keyboard, paste and autofill all work — while the
 * boxes only render it. The active box shows a blinking caret.
 */
export interface DigitInputProps {
  length: number;
  value: string;
  onChange: (value: string) => void;
  /** Render dots instead of digits (passcode). */
  mask?: boolean;
  /** Insert a small gap after this many boxes (e.g. 4 for phone numbers). */
  groupAt?: number;
  label: string;
  autoFocus?: boolean;
  disabled?: boolean;
  onComplete?: (value: string) => void;
  className?: string;
  /** Нүдний хэмжээг дарж бичих (жишээ нь дөрвөлжин болгох). */
  cellClassName?: string;
  /** Нүднүүдийг нэг бүтэн талбар болгон нийлүүлнэ (зайгүй, нимгэн
   * тусгаарлагчтай, зөвхөн хоёр захын булан дугуй) — утасны дугаар. */
  joined?: boolean;
  /**
   * Хөтчийн автобөглөлт. Өгөгдмөл `off` — нууц код, OTP. Утасны дугаарт
   * `tel-national`: iOS/Android хэрэглэгчийн өөрийн дугаарыг санал болгоно.
   * `one-time-code`: SMS-ээр ирсэн кодыг гарын дээр санал болгоно (iOS/Android).
   */
  autoComplete?: "off" | "tel-national" | "one-time-code";
}

export const DigitInput = React.forwardRef<HTMLInputElement, DigitInputProps>(
  (
    {
      length,
      value,
      onChange,
      mask = false,
      groupAt,
      label,
      autoFocus,
      disabled,
      onComplete,
      className,
      cellClassName,
      joined = false,
      autoComplete = "off",
    },
    ref,
  ) => {
    const inputRef = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);
    const [focused, setFocused] = React.useState(false);

    // `value` prop нь өмнөх render-ийнх — мобайл гар (IME, swipe, автобөглөлт)
    // нэг frame дотор хэд хэдэн change event илгээхэд тэр нь хоцорч, дуусахыг
    // буруу мэдэрдэг. Тиймээс өмнөх утгыг ref-д өөрсдөө хөтөлнө.
    const prevRef = React.useRef(value);
    React.useEffect(() => {
      prevRef.current = value;
    }, [value]);

    function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
      const digits = e.target.value.replace(/\D/gu, "");
      // Утасны автобөглөлт заримдаа улсын кодтой ирдэг («+976 9911 2233»):
      // эхнээс нь тасалбал «97699112» болно — сүүлийн оронгуудыг авна. Нэг
      // товчлуурын илүү орон (дүүрсэн үед дарсан) хуучин шигээ хаягдана.
      const next =
        autoComplete === "tel-national" && digits.length > length + 1
          ? digits.slice(-length)
          : digits.slice(0, length);
      const prev = prevRef.current;
      prevRef.current = next;
      onChange(next);
      if (next.length === length && prev.length < length) {
        onComplete?.(next);
      }
    }

    /**
     * Сонголтыг үргэлж төгсгөлд нь нэг цэг болгож хураана.
     *
     * Нүднүүд зөвхөн дүрслэл — бичих, устгах нь ямагт төгсгөлд болно. Гэтэл
     * iOS үл харагдах input дотор ч текст сонгодог (удаан дарах, давхар
     * товших, устгахдаа): сонголтын бариул, томруулагч нь хуудасны давхарга
     * биш, системийн UI тул `opacity-0`-д нуугдахгүй, цэгүүдийн дээгүүр
     * зураас, хагархай дугуй болж харагддаг байв. Мөн дунд нь байрласан
     * курсор дараагийн оронг буруу байранд оруулна. `input-otp`-ийн адил.
     */
    function collapseToEnd(el: HTMLInputElement) {
      const end = el.value.length;
      if (el.selectionStart !== end || el.selectionEnd !== end) {
        el.setSelectionRange(end, end);
      }
    }

    const activeIndex = Math.min(value.length, length - 1);
    const cols = Math.max(length, 6);

    return (
      <div
        className={cn("relative", className)}
        onClick={() => inputRef.current?.focus()}
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          autoComplete={autoComplete}
          aria-label={label}
          value={value}
          onChange={handleChange}
          onSelect={(e) => collapseToEnd(e.currentTarget)}
          onFocus={(e) => {
            setFocused(true);
            collapseToEnd(e.currentTarget);
          }}
          onBlur={() => setFocused(false)}
          autoFocus={autoFocus}
          disabled={disabled}
          // Системийн давхарга `opacity`-г үл тоосон ч текст, курсор,
          // сонголтын өнгө өөрөө тунгалаг; удаан дарахад callout цэс гарахгүй.
          className="absolute inset-0 z-10 cursor-pointer bg-transparent text-base text-transparent opacity-0 [-webkit-text-fill-color:transparent] [-webkit-touch-callout:none] selection:bg-transparent"
          style={{ caretColor: "transparent" }}
        />
        {/* Нүдний өргөнийг дор хаяж 6 нүд (gap-1.5) багтахаар бодно —
            4 оронтой нууц код, 6 оронтой SMS код ямар ч дэлгэцэнд ижил
            хэмжээтэй; 8 оронтой дугаар л мөрөндөө багтахаар нарийсна. */}
        <div
          aria-hidden
          className={cn(
            "flex items-center justify-center",
            joined ? "bg-border gap-px overflow-hidden rounded-md" : "gap-1.5",
          )}
          style={
            {
              "--cell-w": `min(3rem, calc((100% - ${(cols - 1) * 0.375}rem) / ${cols}))`,
            } as React.CSSProperties
          }
        >
          {Array.from({ length }).map((_, i) => {
            const char = value[i];
            const active = focused && i === activeIndex && !disabled;
            return (
              <React.Fragment key={i}>
                {groupAt !== undefined && i === groupAt && (
                  <span className="bg-muted-foreground/40 h-px w-2 shrink-0 rounded-full" />
                )}
                {/* flat cells — the blinking caret alone marks the active one.
                    Цэг, курсор, орон нь DOM-оос хасагдахгүй — ямагт render
                    хийгдэж, opacity-оор л солигдоно; нүд бүр өөрийн давхаргатай
                    (`transform-gpu`). Нэвтрэх карт `backdrop-filter`-тэй тул
                    WebKit тэр дотроос хасагдсан элементийн байрыг дахин
                    зурдаггүй — устгасан нүдэнд хуучин цэг (курсор өнгөрсөн
                    1px багана нь л цэвэрлэгдэн) хагархай дугуй болж үлддэг байв. */}
                <div
                  className={cn(
                    "bg-secondary field-edge relative flex h-12 transform-gpu items-center justify-center text-lg font-semibold tabular-nums",
                    joined
                      ? "min-w-0 flex-1 first:rounded-l-md last:rounded-r-md"
                      : "w-(--cell-w) flex-none rounded-md",
                    // Зөвхөн идэвхтэй нүд хүрээтэй — бүх нүдэнд хүрээ өгөхөд
                    // 8 оронтой дугаарын нарийн нүд капсул шиг тодорч байв.
                    active && "[--input-edge:var(--digit-edge)]",
                    disabled && "opacity-50",
                    cellClassName,
                  )}
                >
                  {mask ? (
                    <span
                      className={cn(
                        "bg-foreground block size-2.5 rounded-full transition-[opacity,scale] duration-150",
                        char ? "scale-100 opacity-100" : "scale-50 opacity-0",
                      )}
                    />
                  ) : (
                    <span
                      className={cn(
                        "transition-[opacity,scale] duration-150",
                        char ? "scale-100 opacity-100" : "scale-75 opacity-0",
                      )}
                    >
                      {char ?? "0"}
                    </span>
                  )}
                  <span
                    className={cn(
                      "bg-foreground absolute top-1/2 left-1/2 h-5 w-px -translate-1/2",
                      !char && active ? "animate-pulse" : "opacity-0",
                    )}
                  />
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  },
);
DigitInput.displayName = "DigitInput";
