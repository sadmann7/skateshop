import { Show } from "@clerk/nextjs";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { LogoMark } from "@/components/logo-mark";

import { demoStorePath, focusClassName, linkClassName } from "./landing-links";

const navLinkClassName = cn(
  linkClassName,
  "inline-flex min-h-11 items-center decoration-transparent",
);

export function LandingHeader() {
  return (
    <header className="wrap flex h-16 items-center justify-between gap-4 sm:h-20">
      <Link
        href="/"
        className={cn(
          "landing-display flex min-h-11 items-center gap-2 rounded-md text-xl tracking-[-0.03em]",
          focusClassName,
        )}
      >
        <LogoMark className="[&_circle]:fill-current [&_rect]:fill-current" />
        skateshop
      </Link>
      <nav
        aria-label="Main"
        className="flex items-center gap-5 text-[15px] sm:gap-7"
      >
        <a href="#included" className={cn(navLinkClassName, "max-md:hidden")}>
          What’s included
        </a>
        <a href="#developers" className={cn(navLinkClassName, "max-md:hidden")}>
          For developers
        </a>
        <a href={demoStorePath} className={navLinkClassName}>
          Demo store
        </a>
        <Show when="signed-out">
          <Link href="/sign-in" className={navLinkClassName}>
            Sign in
          </Link>
        </Show>
        <Show when="signed-in">
          <Link href="/dashboard" className={navLinkClassName}>
            Dashboard
          </Link>
        </Show>
      </nav>
    </header>
  );
}
