import { SegmentedTabs } from "@/components/shared/segmented-tabs";

export type StockMode = "purchase" | "adjust";

const LABEL: Record<StockMode, string> = {
  purchase: "Нөөц нөхөх",
  adjust: "Тоо засах",
};

/**
 * Нөөцийн цонхны хоёр үйлдэл (plan §18.4): худалдан авалт нь үндсэн —
 * өртөг тайланд орно; тоо засах нь тооллогын залруулга, өртөггүй.
 */
export function StockModeToggle({
  value,
  onChange,
}: {
  value: StockMode;
  onChange: (mode: StockMode) => void;
}) {
  return (
    <SegmentedTabs
      label="Нөөцийн үйлдэл"
      tabs={(Object.keys(LABEL) as StockMode[]).map((m) => ({
        value: m,
        label: LABEL[m],
      }))}
      value={value}
      onChange={onChange}
    />
  );
}
