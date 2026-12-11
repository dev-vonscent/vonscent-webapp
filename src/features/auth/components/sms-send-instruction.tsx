import { TriangleAlert } from "lucide-react";

/**
 * verify.mn MO-SMS заавар: код (том) + «хаанаас хаашаа» гэсэн нэг өгүүлбэр.
 * Хоёр SIM-тэй утсанд SMS-ийн өгөгдмөл SIM нь өөр дугаар байж, код буруу
 * дугаараас очих нь элбэг — тэр үед баталгаажилт ажиллахгүй тул SIM-ээ
 * шалгахыг нэг мөрөөр сануулна.
 */
export function SmsSendInstruction({
  phone,
  shortcode,
  code,
}: {
  phone: string;
  shortcode: string;
  code: string;
}) {
  const displayPhone = phone.replace(/^(\d{4})(\d{4})$/u, "$1 $2");
  return (
    <div className="space-y-3">
      {code && (
        <p className="font-serif text-4xl font-semibold tracking-[0.3em] tabular-nums">
          {code}
        </p>
      )}

      <p className="text-muted-foreground text-sm/relaxed">
        Дээрх кодыг{" "}
        <strong className="text-foreground font-semibold tabular-nums">
          {displayPhone}
        </strong>{" "}
        дугаараасаа{" "}
        <strong className="text-foreground font-semibold tabular-nums">
          {shortcode}
        </strong>{" "}
        руу илгээнэ үү.
      </p>

      <p className="text-muted-foreground text-xs text-balance">
        <TriangleAlert className="text-warning -mt-0.5 mr-1 inline size-3.5" />2
        SIM-тэй бол илгээхдээ SIM-ээ шалгаарай.
      </p>
    </div>
  );
}
