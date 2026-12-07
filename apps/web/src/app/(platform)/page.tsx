import { Show } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import { ArrowUpRightIcon } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";

import { LandingDashboardPeek } from "@/components/landing-dashboard-peek";
import { LandingSteps } from "@/components/landing-steps";
import { PlatformFooter } from "@/components/platform-footer";
import { PlatformHeader } from "@/components/platform-header";
import { demoStoreSlug } from "@/lib/site";
import { loadStore } from "@/lib/storefront";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

export default async function Page() {
  const host = (await headers()).get("host") ?? "";
  const rootDomain = getRootDomain();
  const demoStore = await loadStore(demoStoreSlug);
  const demoStoreUrl = demoStore
    ? getStoreUrl(demoStore.slug, host, rootDomain)
    : undefined;

  return (
    <>
      <PlatformHeader variant="landing" />
      <main>
        <section className="overflow-x-clip">
          <div className="mx-auto grid max-w-360 grid-cols-1 gap-6 px-4 pt-12 pb-14 sm:px-6 lg:min-h-160 lg:grid-cols-[minmax(0,1.25fr)_minmax(180px,220px)_minmax(0,1fr)] lg:grid-rows-[auto_auto] lg:content-center lg:gap-x-6 lg:gap-y-7 lg:py-0 xl:min-h-170 xl:grid-cols-[minmax(0,520px)_1fr_minmax(0,380px)] xl:gap-x-8">
            <div className="relative z-10 flex flex-col gap-6 lg:col-start-1 lg:row-start-1 lg:gap-7">
              <div className="inline-flex h-7 max-w-full items-center gap-2 self-start rounded-full bg-card ps-1 pe-2.5 text-xs ring-1 ring-border sm:pe-3 sm:text-[13px] dark:ring-inset">
                <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-secondary px-2 font-medium text-foreground">
                  Payments
                </span>
                <span className="truncate text-soft-foreground">
                  Every store gets its own Stripe account
                </span>
              </div>

              <h1 className="text-[40px] leading-10 font-normal tracking-[-0.06em] text-foreground lg:text-[52px] lg:leading-13 xl:text-[64px] xl:leading-16">
                Every shop gets its own corner of the internet.
              </h1>
            </div>

            <p className="relative z-10 flex flex-col gap-1.5 text-[15px] leading-5.5 text-muted-foreground lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:gap-3 lg:self-center lg:text-base lg:leading-5">
              <span className="text-foreground">
                Open a store on its own subdomain,
              </span>
              <span className="lg:contents">
                <span>sell in the languages your customers read,</span>{" "}
                <span>
                  and get paid into the store&apos;s own Stripe account.
                </span>
              </span>
            </p>

            <div className="relative z-10 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5 lg:col-start-1 lg:row-start-2">
              <Show when="signed-out">
                <Button
                  className="h-11 w-full rounded-full px-4.5 text-base font-medium active:translate-y-0 sm:h-10 sm:w-auto"
                  render={<Link href="/sign-up" />}
                >
                  Open a store
                </Button>
              </Show>
              <Show when="signed-in">
                <Button
                  className="h-11 w-full rounded-full px-4.5 text-base font-medium active:translate-y-0 sm:h-10 sm:w-auto"
                  render={<Link href="/dashboard" />}
                >
                  Go to your stores
                </Button>
              </Show>
              {demoStoreUrl ? (
                <Button
                  variant="outline"
                  className="h-11 w-full rounded-full border-0 bg-card px-4.5 text-base font-medium text-foreground shadow-[0_0_0_1px_var(--border)] hover:bg-muted active:translate-y-0 sm:h-10 sm:w-auto dark:bg-card dark:shadow-edge dark:hover:bg-muted"
                  render={<a href={demoStoreUrl} />}
                >
                  Visit a demo store
                  <ArrowUpRightIcon aria-hidden="true" className="size-4" />
                </Button>
              ) : null}
            </div>

            <div
              aria-hidden="true"
              className="relative flex justify-center pt-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:items-center lg:self-center lg:pt-0"
            >
              <div className="pointer-events-none absolute hidden size-100 rounded-full bg-[radial-gradient(circle_farthest-corner_at_50%_50%,var(--card)_0%,var(--card)_40%,transparent_70%)] lg:block dark:bg-[radial-gradient(circle_farthest-corner_at_50%_50%,var(--popover)_0%,var(--popover)_40%,transparent_70%)]" />
              <svg
                viewBox="0 0 22 12.4"
                className="relative h-25.25 w-45 shrink-0 fill-foreground xl:h-36.5 xl:w-65"
              >
                <rect x="1" y="0.5" width="20" height="8" rx="4" />
                <circle cx="6" cy="10.4" r="1.9" />
                <circle cx="16" cy="10.4" r="1.9" />
              </svg>
            </div>
          </div>
        </section>

        <LandingSteps rootDomain={rootDomain} />
        <LandingDashboardPeek />

        <section aria-labelledby="open-store-cta">
          <div className="mx-auto max-w-360 px-4 sm:px-6">
            <div className="flex flex-col gap-6 rounded-xl bg-primary px-6 py-10 text-primary-foreground lg:flex-row lg:items-end lg:justify-between lg:gap-12 lg:px-12 lg:py-18 dark:bg-card dark:text-foreground dark:shadow-edge">
              <div className="flex flex-col gap-2.5 lg:gap-3">
                <h2
                  id="open-store-cta"
                  className="text-4xl leading-9.5 font-[450] tracking-[-0.06em] lg:text-[56px] lg:leading-14"
                >
                  Open your store this afternoon.
                </h2>
                <p className="text-[15px] leading-5.5 text-primary-foreground/65 lg:text-base lg:leading-6 dark:text-muted-foreground">
                  Pick a subdomain, add a product, connect Stripe.
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-2.5">
                <Show when="signed-out">
                  <Link
                    href="/sign-up"
                    className="inline-flex h-11 w-full items-center justify-center rounded-full bg-primary-foreground px-4.5 text-base font-medium text-primary transition-colors hover:bg-primary-foreground/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:h-10 sm:w-auto dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/85"
                  >
                    Open a store
                  </Link>
                </Show>
                <Show when="signed-in">
                  <Link
                    href="/dashboard"
                    className="inline-flex h-11 w-full items-center justify-center rounded-full bg-primary-foreground px-4.5 text-base font-medium text-primary transition-colors hover:bg-primary-foreground/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:h-10 sm:w-auto dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/85"
                  >
                    Go to your stores
                  </Link>
                </Show>
                <a
                  href="https://github.com/sadmann7/skateshop"
                  className="inline-flex h-11 w-full items-center justify-center rounded-full border border-primary-foreground/16 px-4.5 text-base font-medium text-primary-foreground transition-colors hover:bg-primary-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:h-10 sm:w-auto dark:border-foreground/16 dark:text-foreground dark:hover:bg-muted"
                >
                  Star on GitHub
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <PlatformFooter demoStoreUrl={demoStoreUrl} />
    </>
  );
}
