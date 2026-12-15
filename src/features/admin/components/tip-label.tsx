import type { ReactNode } from "react";
import { InfoTip } from "@/components/shared/info-tip";

/**
 * Админы маягтын талбарын гарчиг + ⓘ тайлбар (hover/товшиход tooltip).
 * Тайлбарыг input-ийн доор байнга харуулахын оронд гарчгийн хажууд нууна —
 * маягт богино, цэвэрхэн харагдана. `tip` хоосон бол зөвхөн гарчиг.
 *
 * <Field label={<TipLabel tip="Ж: «4-6 цаг»">Үнэр барилт</TipLabel>}>
 */
export function TipLabel({
  children,
  tip,
  align,
}: {
  children: ReactNode;
  tip?: ReactNode;
  align?: "start" | "end";
}) {
  if (!tip) return <>{children}</>;
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <InfoTip label="Тайлбар" align={align}>
        {tip}
      </InfoTip>
    </span>
  );
}
