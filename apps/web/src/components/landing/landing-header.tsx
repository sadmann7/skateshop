import { Show } from "@clerk/nextjs";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { LogoMark } from "@/components/logo-mark";
import { demoStoreSlug } from "@/lib/site";

import {
  focusClassName,
  githubUrl,
  sectionLinks,
  textLinkClassName,
} from "./landing-links";
import { LandingMenu } from "./landing-menu";
import { OpenStoreButton } from "./open-store-button";
import { StoreLink } from "./store-link";

const menuLinkClassName = cn(
  "flex min-h-14 items-center border-b text-2xl tracking-[-0.02em]",
  focusClassName,
);

export function LandingHeader({ className }: { className?: string }) {
  return (
    <header
      className={cn(
        "nav landing fixed inset-x-0 top-0 z-40 h-(--landing-nav) bg-background",
        className,
      )}
    >
      <div className="wrap grid h-full grid-cols-[auto_1fr_auto] items-center gap-6">
        <Link
          href="/"
          className={cn(
            "nav__logo flex min-h-11 items-center gap-2 rounded-md text-lg font-medium tracking-[-0.03em]",
            focusClassName,
          )}
        >
          <LogoMark className="size-5.5" />
          skateshop
        </Link>
        <nav
          aria-label="Main"
          className="hidden items-center justify-center gap-7 text-[15px] lg:flex"
        >
          {sectionLinks.map((link) => (
            <a key={link.href} href={link.href} className={textLinkClassName}>
              {link.label}
            </a>
          ))}
          <StoreLink slug={demoStoreSlug} className={textLinkClassName}>
            Demo store
          </StoreLink>
          <a href={githubUrl} className={textLinkClassName}>
            GitHub
          </a>
        </nav>
        <div className="nav__actions col-start-3 flex items-center gap-5">
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className={cn(textLinkClassName, "hidden text-[15px] lg:block")}
            >
              Sign in
            </Link>
          </Show>
          <OpenStoreButton size="default" className="max-sm:hidden" />
          <LandingMenu>
            <nav aria-label="Menu" className="flex flex-col">
              {sectionLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  data-menu-close=""
                  className={menuLinkClassName}
                >
                  {link.label}
                </a>
              ))}
              <StoreLink slug={demoStoreSlug} className={menuLinkClassName}>
                Demo store
              </StoreLink>
              <a href={githubUrl} className={menuLinkClassName}>
                GitHub
              </a>
              <Show when="signed-out">
                <Link href="/sign-in" className={menuLinkClassName}>
                  Sign in
                </Link>
              </Show>
            </nav>
            <OpenStoreButton className="mt-8 w-full" />
          </LandingMenu>
        </div>
      </div>
    </header>
  );
}
