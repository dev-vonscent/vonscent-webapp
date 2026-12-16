"use client";

import { MessageCircle, Phone } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "@/components/icons/brand-icons";
import { useChatLauncher } from "@/features/chat/use-chat-launcher";
import { type NoticeChannel, splitNotice } from "../lib/notice-links";

export interface NoticeContacts {
  facebook?: string;
  instagram?: string;
  /** Утасны дугаар (зай, зураасгүй ч болно). */
  phone?: string;
}

const LABEL: Record<NoticeChannel, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  phone: "Залгах",
  chat: "Чат",
};

const ICON: Record<
  NoticeChannel,
  React.ComponentType<{ className?: string }>
> = {
  facebook: FacebookIcon,
  instagram: InstagramIcon,
  phone: Phone,
  chat: MessageCircle,
};

const CHIP =
  "bg-background hover:bg-accent text-foreground inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium";

/**
 * Анхааруулгын текст + дурдсан лавлах сувгуудын товч. Текст дотор холбоос
 * хийхгүй — догол мөрөнд онцолсон үг шиг харагдаж, утсан дээр дарахад
 * жижиг байв. Оронд нь текстэд нэрлэгдсэн суваг бүр (`splitNotice`) доор
 * дүрстэй товч болно; хаяггүй суваг гарахгүй.
 */
export function NoticeText({
  text,
  contacts,
}: {
  text: string;
  contacts?: NoticeContacts;
}) {
  const { launch } = useChatLauncher();
  const href: Partial<Record<NoticeChannel, string>> = {
    facebook: contacts?.facebook,
    instagram: contacts?.instagram,
    phone: contacts?.phone
      ? `tel:${contacts.phone.replace(/[^\d+]/g, "")}`
      : undefined,
  };
  const available = new Set<NoticeChannel>([
    "chat",
    ...(Object.keys(href) as NoticeChannel[]).filter((k) => href[k]),
  ]);
  const channels = splitNotice(text, available).flatMap((p) =>
    p.kind === "link" ? [p.channel] : [],
  );

  return (
    <div className="space-y-3">
      <p>{text}</p>
      {channels.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Лавлах">
          {channels.map((c) => {
            const Icon = ICON[c];
            const body = (
              <>
                <Icon className="size-3.5" aria-hidden />
                {LABEL[c]}
              </>
            );
            return c === "chat" ? (
              <button
                key={c}
                type="button"
                onClick={() => void launch()}
                className={CHIP}
              >
                {body}
              </button>
            ) : (
              <a
                key={c}
                href={href[c]}
                className={CHIP}
                {...(c === "phone"
                  ? {}
                  : { target: "_blank", rel: "noopener noreferrer" })}
              >
                {body}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
