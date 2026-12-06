import { Show } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import { ArrowUpRightIcon } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { cache, Suspense } from "react";

import { LandingDashboardPeek } from "@/components/landing-dashboard-peek";
import { LandingSteps } from "@/components/landing-steps";
import { PlatformFooter } from "@/components/platform-footer";
import { demoStoreSlug } from "@/lib/site";
import { loadStore } from "@/lib/storefront";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

export default function Page() {
  const rootDomain = getRootDomain();

  return (
    <>
      <main>
        <section className="mx-auto flex max-w-6xl flex-col items-center gap-7 px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-24 sm:pb-28">
          <div className="inline-flex max-w-full items-center gap-2 rounded-full border bg-card py-1 ps-1.5 pe-3 text-[13px] text-muted-foreground">
            <span className="inline-flex h-[18px] shrink-0 items-center rounded-full bg-[#C53B20] px-2 text-[11px] font-semibold text-white">
              Payments
            </span>
            <span className="truncate">
              Every store gets its own Stripe account
            </span>
          </div>

          <h1 className="max-w-[980px] text-[2.5rem] leading-[0.98] font-extrabold tracking-[-0.045em] text-balance font-stretch-expanded sm:text-6xl lg:text-[76px] lg:leading-[72px]">
            Every shop gets its own corner of the internet.
          </h1>

          <p className="max-w-[620px] text-base leading-relaxed text-pretty text-muted-foreground sm:text-[19px] sm:leading-[30px]">
            Open a store on its own subdomain, sell in the languages your
            customers read, and get paid into the store&apos;s own Stripe
            account.
          </p>

          <Suspense fallback={<div aria-hidden="true" className="h-13" />}>
            <HeroActions />
          </Suspense>
        </section>

        <LandingSteps rootDomain={rootDomain} />
        <LandingDashboardPeek rootDomain={rootDomain} />

        <section
          aria-labelledby="open-store-cta"
          className="bg-[#18191C] text-[#F2F3F0] dark:border-t dark:bg-[#1D1E20]"
        >
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-8 px-4 py-14 sm:px-6 sm:py-18 lg:flex-row lg:items-center lg:gap-12">
            <div className="flex flex-col gap-2.5">
              <h2
                id="open-store-cta"
                className="text-3xl leading-[1.1] font-extrabold tracking-[-0.035em] text-balance text-[#F2F3F0] font-stretch-expanded sm:text-[40px] sm:leading-[44px]"
              >
                Open your store this afternoon.
              </h2>
              <p className="text-base leading-[26px] text-[#A2A5A8]">
                Pick a subdomain, add a product, connect Stripe.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Suspense>
                <Show when="signed-out">
                  <Link
                    href="/sign-up"
                    className="inline-flex h-12 items-center justify-center rounded-[10px] bg-[#F2F3F0] px-5.5 text-base font-medium text-[#18191C] transition-colors hover:bg-[#F2F3F0]/90 focus-visible:ring-2 focus-visible:ring-[#F2F3F0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#18191C] focus-visible:outline-none dark:focus-visible:ring-offset-[#1D1E20]"
                  >
                    Open a store
                  </Link>
                </Show>
                <Show when="signed-in">
                  <Link
                    href="/dashboard"
                    className="inline-flex h-12 items-center justify-center rounded-[10px] bg-[#F2F3F0] px-5.5 text-base font-medium text-[#18191C] transition-colors hover:bg-[#F2F3F0]/90 focus-visible:ring-2 focus-visible:ring-[#F2F3F0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#18191C] focus-visible:outline-none dark:focus-visible:ring-offset-[#1D1E20]"
                  >
                    Go to your stores
                  </Link>
                </Show>
              </Suspense>
              <a
                href="https://github.com/sadmann7/skateshop"
                className="inline-flex h-12 items-center justify-center rounded-[10px] border border-white/20 px-5.5 text-base font-medium text-[#F2F3F0] transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#F2F3F0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#18191C] focus-visible:outline-none dark:focus-visible:ring-offset-[#1D1E20]"
              >
                Star on GitHub
              </a>
            </div>
          </div>
        </section>
      </main>
      <Suspense>
        <Footer />
      </Suspense>
    </>
  );
}

const getDemoStoreUrl = cache(async () => {
  const host = (await headers()).get("host") ?? "";
  const demoStore = await loadStore(demoStoreSlug);
  return demoStore
    ? getStoreUrl(demoStore.slug, host, getRootDomain())
    : undefined;
});

async function Footer() {
  return <PlatformFooter demoStoreUrl={await getDemoStoreUrl()} />;
}

async function HeroActions() {
  const demoStoreUrl = await getDemoStoreUrl();

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
      <Show when="signed-out">
        <Button
          size="lg"
          className="h-12 rounded-[10px] px-5.5 text-base font-medium"
          render={<Link href="/sign-up" />}
        >
          Open a store
        </Button>
      </Show>
      <Show when="signed-in">
        <Button
          size="lg"
          className="h-12 rounded-[10px] px-5.5 text-base font-medium"
          render={<Link href="/dashboard" />}
        >
          Go to your stores
        </Button>
      </Show>
      {demoStoreUrl ? (
        <Button
          size="lg"
          variant="outline"
          className="h-12 rounded-[10px] bg-card px-5.5 text-base font-medium dark:bg-card"
          render={<a href={demoStoreUrl} />}
        >
          Visit a demo store
          <ArrowUpRightIcon
            aria-hidden="true"
            className="size-4 text-muted-foreground"
          />
        </Button>
      ) : null}
    </div>
  );
}
