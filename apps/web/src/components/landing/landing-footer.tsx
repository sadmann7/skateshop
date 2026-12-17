import { Show } from "@clerk/nextjs";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import Script from "next/script";

import { LogoMark } from "@/components/logo-mark";
import { demoStoreSlug } from "@/lib/site";

import { githubUrl, sectionLinks, textLinkClassName } from "./landing-links";
import { OpenStoreButton } from "./open-store-button";
import { StoreLink } from "./store-link";

const footerLinkClassName = cn(
  textLinkClassName,
  "flex min-h-11 w-fit items-center sm:min-h-8",
);

function FooterColumn({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <h3 className="pb-2 text-[13px] font-medium">{title}</h3>
      {children}
    </div>
  );
}

export function LandingFooter({ className }: { className?: string }) {
  return (
    <footer className={cn("closing landing", className)}>
      <div className="wrap justify-between gap-6 sm:gap-12">
        <div className="flex flex-col gap-8">
          <h2
            id="start-heading"
            data-moment="liquid-type"
            className="max-w-[14ch] text-[clamp(2.75rem,6.6vw,6rem)]/[0.98] tracking-[-0.04em] text-balance"
          >
            A store on its own address
          </h2>
          <Script
            type="module"
            src="/assets/moments/moments.js"
            strategy="lazyOnload"
          />
          <p className="max-w-[42ch] text-lg/7 text-soft-foreground sm:text-xl/normal">
            Create the store first. Connect Stripe and add products once it
            exists.
          </p>
          <OpenStoreButton size="xl" className="w-full" />
        </div>
        <div className="flex flex-col gap-8">
          <div className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-12">
            <nav
              aria-label="On this page"
              className="max-lg:row-span-3 lg:col-span-3"
            >
              <FooterColumn title="On this page">
                {sectionLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    className={footerLinkClassName}
                  >
                    {link.label}
                  </a>
                ))}
              </FooterColumn>
            </nav>
            <nav aria-label="Demo stores" className="lg:col-span-3">
              <FooterColumn title="Demo stores">
                <StoreLink slug={demoStoreSlug} className={footerLinkClassName}>
                  Kickflip Supply
                </StoreLink>
                <StoreLink slug="rayo" className={footerLinkClassName}>
                  Rayo Skate
                </StoreLink>
              </FooterColumn>
            </nav>
            <nav aria-label="Source" className="lg:col-span-3">
              <FooterColumn title="Source">
                <a href={githubUrl} className={footerLinkClassName}>
                  GitHub
                </a>
                <a
                  href={`${githubUrl}/blob/main/LICENSE.md`}
                  className={footerLinkClassName}
                >
                  MIT license
                </a>
              </FooterColumn>
            </nav>
            <nav aria-label="Account" className="lg:col-span-3">
              <FooterColumn title="Account">
                <Show when="signed-out">
                  <Link href="/sign-in" className={footerLinkClassName}>
                    Sign in
                  </Link>
                </Show>
                <Show when="signed-in">
                  <Link href="/dashboard" className={footerLinkClassName}>
                    Dashboard
                  </Link>
                </Show>
              </FooterColumn>
            </nav>
          </div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LogoMark className="size-5" />
            skateshop is open source under the MIT license.
          </p>
        </div>
      </div>
    </footer>
  );
}
