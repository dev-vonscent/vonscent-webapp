/**
 * Төлөгдөөгүй захиалгыг орхих — «Дараа захиалах» / «Устгах» (0124).
 * Төлбөрийн хуудас ба «Миний захиалга»-ын дэлгэрэнгүй хоёулаа үүгээр явна.
 *
 * `paid` — сервер цуцлахаасаа өмнө QPay-ээс асуухад мөнгө орсон байсан;
 * захиалга цуцлагдаагүй, дуудагч төлөгдсөн төлөвийг харуулна.
 */
export type AbandonResult =
  | { ok: true }
  | { ok: false; paid: true }
  /**
   * Захиалга аль хэдийн цуцлагдсан (жишээ нь «Дараа захиалах» дарсны дараа
   * back-swipe-аар сэргэсэн хуучин хуудас). `saved` — «Дараа захиалах»-д
   * хадгалсан мөр одоо ч бий эсэх (сервер шалгасан).
   */
  | { ok: false; paid?: false; cancelled: true; saved: boolean }
  | { ok: false; paid?: false; cancelled?: false; message: string };

/**
 * Энэ табд тухайн захиалгыг «Дараа захиалах»/«Устгах»-аар орхисон гэсэн
 * тэмдэг (sessionStorage). Safari-ийн back-swipe нь Next-ийн router cache-ээс
 * хуучин төлбөрийн хуудсыг хуучин `view`-тэйгээр дахин mount хийдэг тул
 * хуудас энэ тэмдгийг хараад төлбөрийн үйлдлүүдийг харуулахаас өмнө бодит
 * төлвөө серверээс уншина. Тэмдэг нь зөвхөн «дахин шалга» гэсэн дохио —
 * «хадгалсан» гэж харуулах эсэхийг үргэлж сервер шийднэ.
 */
const ABANDONED_KEY = (token: string) => `vonscent-abandoned-${token}`;

export function markAbandoned(token: string) {
  try {
    sessionStorage.setItem(ABANDONED_KEY(token), "1");
  } catch {
    // Хадгалах газаргүй — хуудас серверийн хариугаар (409) л мэднэ.
  }
}

export function wasAbandoned(token: string): boolean {
  try {
    return sessionStorage.getItem(ABANDONED_KEY(token)) === "1";
  } catch {
    return false;
  }
}

export async function requestAbandon(
  token: string,
  saveForLater: boolean,
): Promise<AbandonResult> {
  const res = await fetch("/api/payments/abandon", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, saveForLater }),
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as {
    ok?: boolean;
    paid?: boolean;
    cancelled?: boolean;
    saved?: boolean;
    error?: string;
  } | null;
  if (data?.paid) return { ok: false, paid: true };
  if (res?.ok && data?.ok) {
    markAbandoned(token);
    return { ok: true };
  }
  if (data?.cancelled) {
    return { ok: false, cancelled: true, saved: Boolean(data.saved) };
  }
  return {
    ok: false,
    message:
      data?.error === "UNAUTHORIZED" || data?.error === "FORBIDDEN"
        ? "Энэ захиалгыг өөрчлөхийн тулд захиалсан бүртгэлээрээ нэвтэрнэ үү."
        : data?.error === "CHECK_FAILED"
          ? "Төлбөрийн төлөвийг шалгаж чадсангүй. Хэдэн секундын дараа дахин оролдоно уу."
          : data?.error === "NO_SNAPSHOT"
            ? "Энэ захиалгыг хадгалах боломжгүй байна. «Устгах» эсвэл төлбөрөө төлнө үү."
            : data?.error === "NOT_PENDING"
              ? "Энэ захиалга төлбөр хүлээж буй төлөвт байхаа больсон."
              : "Үйлдэл амжилтгүй боллоо. Дахин оролдоно уу.",
  };
}
