import { USED_GOODS_CONSENT_BODY } from "@/lib/constants";
import type { ExtraInventoryMode } from "@/db/types";

/**
 * Хэрэглэсэн барааны зөвшөөрлийн текст — сагсанд хэдэн ийм бараа байгаагаар
 * эхлэл нь өөр. 0 = хуучин сагс (тэмдэггүй, сервер хэлсэн) — бараа нь
 * тодорхойгүй тул ерөнхий.
 */
export function usedGoodsConsentText(count: number): string {
  const lead =
    count === 1
      ? "Энэ нь"
      : count > 1
        ? "Эдгээр нь"
        : "Сагсанд буй хоосон болон үлдэгдэлтэй шил нь";
  return `${lead} ${USED_GOODS_CONSENT_BODY}`;
}

/** Жагсаалтын мөр: «Absolu Aventus (хоосон шил)». */
export function usedGoodsItemLabel(e: {
  name: string;
  mode: ExtraInventoryMode;
  categoryName: string;
}): string {
  const kind =
    e.mode === "leftover_liquid"
      ? "үлдэгдэлтэй шил"
      : e.categoryName.toLocaleLowerCase("mn");
  return kind ? `${e.name} (${kind})` : e.name;
}
