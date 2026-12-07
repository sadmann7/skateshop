import { Show } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";

import { LogoMark } from "@/components/logo-mark";
import { demoStoreSlug } from "@/lib/site";

import { StoreLink } from "./store-link";

export const githubUrl = "https://github.com/sadmann7/skateshop";

export const navLinkClassName =
  "rounded-md px-2 py-1.5 text-sm text-soft-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

export const pillClassName = "h-10 rounded-full px-4.5 text-base";

export const lightPillClassName =
  "border-transparent bg-card shadow-edge hover:bg-muted dark:border-transparent dark:bg-card dark:hover:bg-muted";

export function LandingHeader() {
  return (
    <header className="mx-auto flex h-16 w-full max-w-300 items-center gap-4 px-4 sm:px-6">
      <Link
        href="/"
        className="-ms-1 flex items-center gap-2 rounded-md px-1 py-1 text-[17px] font-medium tracking-[-0.03em] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <LogoMark className="size-5.5" />
        skateshop
      </Link>
      <nav aria-label="Main" className="ms-4 hidden items-center gap-1 sm:flex">
        <StoreLink slug={demoStoreSlug} className={navLinkClassName}>
          Demo store
        </StoreLink>
        <a href={githubUrl} className={navLinkClassName}>
          GitHub
        </a>
      </nav>
      <div className="ms-auto flex items-center gap-2">
        <Show when="signed-out">
          <Button
            variant="outline"
            size="sm"
            className={`h-8 px-3 text-sm ${lightPillClassName}`}
            render={<Link href="/sign-in" />}
          >
            Sign in
          </Button>
          <Button
            size="sm"
            className="h-8 px-3 text-sm"
            render={<Link href="/sign-up" />}
          >
            Open a store
          </Button>
        </Show>
        <Show when="signed-in">
          <Button
            size="sm"
            className="h-8 px-3 text-sm"
            render={<Link href="/dashboard" />}
          >
            Dashboard
          </Button>
        </Show>
      </div>
    </header>
  );
}
