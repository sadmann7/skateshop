import Link from "next/link";

import { LogoMark } from "@/components/logo-mark";
import { demoStoreSlug } from "@/lib/site";

import { githubUrl, navLinkClassName } from "./landing-header";
import { StoreLink } from "./store-link";

export function LandingFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-300 flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <LogoMark className="size-5" />
          Open source under the MIT license.
        </p>
        <nav
          aria-label="Footer"
          className="-ms-2 flex flex-wrap gap-1 sm:ms-0 sm:-me-2"
        >
          <StoreLink slug={demoStoreSlug} className={navLinkClassName}>
            Kickflip
          </StoreLink>
          <StoreLink slug="rayo" className={navLinkClassName}>
            Rayo
          </StoreLink>
          <a href={githubUrl} className={navLinkClassName}>
            GitHub
          </a>
          <Link href="/sign-in" className={navLinkClassName}>
            Sign in
          </Link>
        </nav>
      </div>
    </footer>
  );
}
