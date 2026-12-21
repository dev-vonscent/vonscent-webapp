import { Logo } from "@/components/shared/logo";
import { KeyboardInset } from "@/components/shared/keyboard-inset";
import { Suspense } from "react";
import {
  AuthBackPill,
  AuthBackPillFallback,
} from "@/features/auth/components/auth-back-pill";
import { ContactFab } from "@/components/shared/social-links";
import { HeaderChatButton } from "@/features/chat/components/header-chat-button";
import { SITE } from "@/lib/constants";
import { GRAIN } from "@/lib/textures";

/* Glass orbs — radial highlight gives a soft 3D ball feel; colors follow the
   active theme via --orb-a/--orb-b/--orb-c (globals.css). */
const ORB_A = `radial-gradient(circle at 32% 28%, var(--orb-b) 0%, var(--orb-a) 38%, transparent 72%)`;
const ORB_B = `radial-gradient(circle at 30% 25%, var(--orb-b) 0%, var(--orb-c) 42%, transparent 74%)`;

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-4 pt-14 pb-[calc(3.5rem+var(--kb-inset,0px))] transition-[padding-bottom] duration-300 ease-out sm:pt-8 sm:pb-[calc(2rem+var(--kb-inset,0px))]">
      {/* iOS: lift the form above the on-screen keyboard */}
      <KeyboardInset />

      {/* ── Backdrop: drifting glass orbs + fade to the page background ── */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div
          className="absolute top-24 -left-24 size-72 rounded-full blur-[2px] sm:-left-36 sm:size-104"
          style={{
            backgroundImage: ORB_A,
            animation: "drift 9s ease-in-out infinite",
          }}
        />
        <div
          className="absolute -right-20 -bottom-28 size-80 rounded-full blur-[3px] sm:-right-24 sm:-bottom-40 sm:size-128"
          style={{
            backgroundImage: ORB_B,
            animation: "drift 12s ease-in-out infinite",
          }}
        />
        <div
          className="absolute top-16 right-16 hidden size-32 rounded-full blur-[1px] sm:block"
          style={{
            backgroundImage: ORB_A,
            animation: "drift 7s ease-in-out infinite",
          }}
        />
        <div className="from-background absolute inset-x-0 bottom-0 h-[45%] bg-linear-to-t to-transparent" />
        {/* fine grain over everything */}
        <div
          className="absolute inset-0 opacity-[0.05] mix-blend-overlay"
          style={{ backgroundImage: GRAIN }}
        />
      </div>

      {/* ── Back pill (contextual: shop, gift flow `?next=`, or login on forgot-password) ── */}
      <Suspense fallback={<AuthBackPillFallback />}>
        <AuthBackPill />
      </Suspense>
      {/* Тусламж — дэлгүүрийн адил: утсанд баруун дээд булангийн чатын
          товч (FAB утсанд нуугддаг), desktop-д баруун доод булангийн FAB. */}
      <HeaderChatButton className="glass text-muted-foreground hover:text-foreground shadow-soft absolute top-4 right-4 z-10 size-9 rounded-full sm:top-6 sm:right-6 md:hidden" />
      <Suspense fallback={null}>
        <ContactFab />
      </Suspense>

      {/* ── Brand mark + tagline ── */}
      <div className="animate-fade-up relative z-10 mb-8 flex flex-col items-center gap-3 sm:mb-6">
        <Logo className="text-3xl" />
        <div className="text-muted-foreground flex items-center gap-3 text-[11px] tracking-[0.35em] uppercase [@media(max-height:700px)]:hidden">
          <span className="gold-rule w-8" />
          {SITE.tagline}
          <span className="gold-rule w-8" />
        </div>
      </div>

      {/* ── Glass form card ── */}
      <main className="relative z-10 w-full max-w-sm">
        {/* soft halo behind the card */}
        <div
          aria-hidden
          className="bg-foreground/5 absolute -inset-6 -z-10 rounded-[2.5rem] blur-2xl"
        />
        <div className="glass shadow-lift ring-foreground/10 relative rounded-3xl p-6 ring-1 sm:p-7">
          {/* hairline shine along the top edge */}
          <div
            aria-hidden
            className="via-foreground/25 absolute inset-x-10 top-0 h-px bg-linear-to-r from-transparent to-transparent"
          />
          {children}
        </div>
      </main>

      {/* ── Footnote — намхан дэлгэцэнд нууна, auth хуудас scroll-гүй багтана ── */}
      <p className="text-muted-foreground/70 animate-fade-up relative z-10 mt-8 text-center text-[11px] tracking-[0.3em] uppercase [animation-delay:300ms] sm:mt-6 [@media(max-height:700px)]:hidden">
        {SITE.name} · Est. Ulaanbaatar
      </p>
    </div>
  );
}
