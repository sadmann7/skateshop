import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { Wordmark } from "@/components/wordmark";

import { AccountLink } from "./account-link";
import { demoStorePath, focusClassName } from "./landing-links";
import { SignedInScript } from "./signed-in-script";

const navLinkClassName = cn(
  focusClassName,
  "inline-flex min-h-11 items-center rounded-lg px-2 transition-[background-color,translate] hover:bg-current/5 active:translate-y-px sm:px-3",
);

export function LandingHeader() {
  return (
    <header className="landing-accent">
      <SignedInScript />
      <div className="wrap flex h-(--landing-header-height) items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="skateshop"
          className={cn(
            "flex min-h-11 items-center rounded-md text-xl",
            focusClassName,
          )}
        >
          <Wordmark />
        </Link>
        <nav
          aria-label="Main"
          className="-me-2 flex items-center gap-1 text-[15px] sm:-me-3"
        >
          <a href="#included" className={cn(navLinkClassName, "max-md:hidden")}>
            What’s included
          </a>
          <a
            href="#developers"
            className={cn(navLinkClassName, "max-md:hidden")}
          >
            For developers
          </a>
          <a href={demoStorePath} className={navLinkClassName}>
            Demo store
          </a>
          <AccountLink className={navLinkClassName} />
        </nav>
      </div>
    </header>
  );
}
