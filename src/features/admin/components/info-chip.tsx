import type * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const CHIP =
  "bg-secondary text-secondary-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs [&>svg]:size-3.5 [&>svg]:shrink-0";
const CHIP_LINK = `${CHIP} hover:bg-secondary/70 hover:text-foreground`;

/**
 * Админы жагсаалтын нэг мэдээллийн chip (огноо, эх сурвалж, захиалга г.м.) —
 * «·»-ээр залгасан урт саарал мөрийн оронд. `href` өгвөл холбоос.
 */
export function InfoChip({
  icon: Icon,
  href,
  title,
  className,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  title?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const body = (
    <>
      <Icon aria-hidden />
      {children}
    </>
  );
  return href ? (
    <Link href={href} title={title} className={cn(CHIP_LINK, className)}>
      {body}
    </Link>
  ) : (
    <span title={title} className={cn(CHIP, className)}>
      {body}
    </span>
  );
}

/**
 * Хэрэглэгчийн нэр → `/admin/customers/<id>`. id байхгүй (зочин, устгасан
 * бүртгэл) бол энгийн текст.
 */
export function CustomerLink({
  userId,
  className,
  children,
}: {
  userId: string | null | undefined;
  className?: string;
  children: React.ReactNode;
}) {
  if (!userId) return <span className={className}>{children}</span>;
  return (
    <Link
      href={`/admin/customers/${userId}`}
      className={cn(
        "hover:text-gold-strong underline-offset-4 hover:underline",
        className,
      )}
    >
      {children}
    </Link>
  );
}
