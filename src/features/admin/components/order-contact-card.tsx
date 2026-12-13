"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Copy, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { orderAddressCopy } from "@/features/admin/lib/order-contact";

type Props = {
  order: {
    contact_name: string;
    contact_phone: string;
    contact_email: string | null;
    ship_city: string | null;
    ship_district: string | null;
    ship_detail: string | null;
    note: string | null;
  };
  customerId: string | null;
};

/**
 * Захиалгын дэлгэрэнгүй дэх «Хэрэглэгч ба хаяг». Админ хүргэгчид дамжуулахдаа
 * хоёр л удаа хуулна: утас, ба хаяг + шинэ мөрөнд тэмдэглэл (бүсийн код,
 * бэлгийн боолтгүй — `orderAddressCopy`).
 */
export function OrderContactCard({ order, customerId }: Props) {
  const addr = orderAddressCopy(order);
  return (
    <Card>
      <CardContent className="p-5 text-sm">
        <h2 className="font-medium">Хэрэглэгч ба хаяг</h2>
        <p className="text-muted-foreground mt-1">
          {order.contact_name}
          {order.contact_email ? ` · ${order.contact_email}` : ""}
        </p>

        <div className="mt-4">
          <Rule />
          <ContactRow
            icon={Phone}
            label="Утас"
            copyText={order.contact_phone}
          >
            <p className="tabular-nums">{order.contact_phone}</p>
          </ContactRow>
          <Rule />
          <ContactRow icon={MapPin} label="Хаяг" copyText={addr.text}>
            <p>{addr.address}</p>
            {addr.note && (
              <p className="text-muted-foreground mt-0.5 whitespace-pre-line">
                {addr.note}
              </p>
            )}
          </ContactRow>
          <Rule />
        </div>

        {customerId && (
          <Link
            href={`/admin/customers/${customerId}`}
            className="text-gold-strong mt-4 inline-block hover:underline"
          >
            Бүртгэлтэй хэрэглэгчийн профайл →
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Сайтын `--border` нь тунгалаг (DESIGN.md: хүрээгүй) тул мөр хоорондын
 * зураасыг foreground-оос 10%-иар будна — админ хуулах мөрүүдээ ялгаж харна.
 */
function Rule() {
  return <Separator className="bg-foreground/10" />;
}

function ContactRow({
  icon: Icon,
  label,
  copyText,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  /** Зөвхөн дэлгэц уншигчид — дүрс нь харагдах шошго. */
  label: string;
  copyText: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = React.useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard хаалттай — утга дэлгэцэнд сонгогдохоор байгаа.
    }
  }

  return (
    <div className="flex items-center gap-3 py-3">
      <Icon
        aria-label={label}
        className="text-muted-foreground size-4 shrink-0"
      />
      <div className="min-w-0 flex-1 text-base wrap-break-word">
        {children}
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={onCopy}
        aria-label={`${label} хуулах`}
        className="shrink-0"
      >
        {copied ? (
          <Check className="text-success size-4" />
        ) : (
          <Copy className="size-4" />
        )}
      </Button>
    </div>
  );
}
