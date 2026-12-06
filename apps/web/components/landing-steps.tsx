import { CheckIcon } from "lucide-react";

import { fontArabic } from "@/lib/fonts";

const languageSamples = [
  {
    code: "EN",
    label: "Classic Deck",
    locale: "en",
    isActive: true,
    isRtl: false,
  },
  {
    code: "ES",
    label: "Tabla clásica",
    locale: "es",
    isActive: false,
    isRtl: false,
  },
  {
    code: "AR",
    label: "لوح كلاسيكي",
    locale: "ar",
    isActive: false,
    isRtl: true,
  },
];

const variantRows = [
  { size: "8.0″", stock: "12 in stock", isSoldOut: false },
  { size: "8.25″", stock: "8 in stock", isSoldOut: false },
  { size: "8.5″", stock: "Sold out", isSoldOut: true },
];

export function LandingSteps({ rootDomain }: { rootDomain: string }) {
  return (
    <section aria-labelledby="how-a-store-opens" className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 sm:py-24">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end lg:gap-12">
          <h2
            id="how-a-store-opens"
            className="max-w-[640px] text-3xl leading-[1.1] font-extrabold tracking-[-0.035em] text-balance font-stretch-expanded sm:text-[40px] sm:leading-[44px]"
          >
            Open a store in four steps.
          </h2>
          <p className="max-w-[440px] text-base leading-[26px] text-pretty text-muted-foreground">
            No code and no theme to install. Every store runs on the same
            template; you bring the name, the color and the products.
          </p>
        </div>

        <ol role="list" className="grid gap-4 lg:grid-cols-12">
          <li className="flex flex-col justify-between gap-6 overflow-hidden rounded-[20px] border bg-card p-6 sm:p-7 lg:col-span-7">
            <div className="flex flex-col gap-1.5">
              <span
                aria-hidden="true"
                className="font-mono text-xs font-medium text-[#C53B20] dark:text-coping"
              >
                01
              </span>
              <h3 className="text-[22px] leading-[28px] font-bold tracking-[-0.02em]">
                Pick its address
              </h3>
              <p className="max-w-md text-[15px] leading-[24px] text-pretty text-muted-foreground">
                Name the store and claim a subdomain. Its country sets the
                currency.
              </p>
            </div>

            <div
              aria-hidden="true"
              className="flex flex-col gap-3.5 rounded-2xl border bg-background p-4 pb-5"
            >
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-border" />
                <span className="size-2 rounded-full bg-border" />
                <span className="size-2 rounded-full bg-border" />
              </div>
              <div className="flex h-14 items-center justify-between gap-2 rounded-xl border-2 border-foreground bg-card px-3.5 ring-4 ring-cobalt/15 sm:px-4">
                <span className="min-w-0 truncate font-mono text-base sm:text-xl">
                  <span className="font-medium text-foreground">kickflip</span>
                  <span className="text-muted-foreground">.{rootDomain}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success">
                  <CheckIcon className="size-3" />
                  Available
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5">
                  <span className="text-muted-foreground">Country</span>
                  <span className="font-medium">United States</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5">
                  <span className="text-muted-foreground">Currency</span>
                  <span className="font-mono font-medium">USD</span>
                </span>
              </div>
            </div>
          </li>

          <li className="flex flex-col justify-between gap-6 overflow-hidden rounded-[20px] border bg-card p-6 sm:p-7 lg:col-span-5">
            <div className="flex flex-col gap-1.5">
              <span
                aria-hidden="true"
                className="font-mono text-xs font-medium text-[#C53B20] dark:text-coping"
              >
                02
              </span>
              <h3 className="text-[22px] leading-[28px] font-bold tracking-[-0.02em]">
                Choose its languages
              </h3>
              <p className="text-[15px] leading-[24px] text-pretty text-muted-foreground">
                English, Spanish, German or Arabic, right to left included.
              </p>
            </div>

            <div aria-hidden="true" className="flex flex-col gap-2">
              {languageSamples.map((sample) => (
                <div
                  key={sample.code}
                  className={
                    sample.isActive
                      ? "flex h-12 items-center justify-between rounded-xl bg-foreground px-4 text-sm font-medium text-background"
                      : sample.isRtl
                        ? "flex h-12 flex-row-reverse items-center justify-between rounded-xl border bg-background px-4 text-sm font-medium"
                        : "flex h-12 items-center justify-between rounded-xl border bg-background px-4 text-sm font-medium"
                  }
                >
                  <span
                    lang={sample.locale}
                    dir={sample.isRtl ? "rtl" : "ltr"}
                    style={
                      sample.isRtl
                        ? { fontFamily: fontArabic.style.fontFamily }
                        : undefined
                    }
                  >
                    {sample.label}
                  </span>
                  <span
                    className={
                      sample.isActive
                        ? "font-mono text-xs opacity-70"
                        : "font-mono text-xs text-muted-foreground"
                    }
                  >
                    {sample.code}
                  </span>
                </div>
              ))}
            </div>
          </li>
          <li className="flex flex-col justify-between gap-6 overflow-hidden rounded-[20px] border bg-card p-6 sm:p-7 lg:col-span-5">
            <div className="flex flex-col gap-1.5">
              <span
                aria-hidden="true"
                className="font-mono text-xs font-medium text-[#C53B20] dark:text-coping"
              >
                03
              </span>
              <h3 className="text-[22px] leading-[28px] font-bold tracking-[-0.02em]">
                Connect Stripe
              </h3>
              <p className="text-[15px] leading-[24px] text-pretty text-muted-foreground">
                The store gets its own Stripe account. Money goes straight to
                it.
              </p>
            </div>

            <div
              aria-hidden="true"
              className="divide-y overflow-hidden rounded-2xl border bg-background"
            >
              <div className="flex flex-col gap-1 p-4">
                <span className="text-xs text-muted-foreground">
                  Paid out this month
                </span>
                <span className="font-mono text-[28px] leading-[34px] font-medium tabular-nums">
                  $1,284.50
                </span>
              </div>
              <div className="flex h-11 items-center justify-between px-4 text-sm">
                <span className="font-medium">Card payments</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                  <span className="size-1.5 rounded-full bg-success" />
                  Active
                </span>
              </div>
              <div className="flex h-11 items-center justify-between gap-3 px-4 text-sm">
                <span className="font-medium">Payouts</span>
                <span className="font-mono text-xs text-muted-foreground">
                  •••• 6789 · daily
                </span>
              </div>
            </div>
          </li>

          <li className="flex flex-col justify-between gap-6 overflow-hidden rounded-[20px] border bg-card p-6 sm:p-7 lg:col-span-7">
            <div className="flex flex-col gap-1.5">
              <span
                aria-hidden="true"
                className="font-mono text-xs font-medium text-[#C53B20] dark:text-coping"
              >
                04
              </span>
              <h3 className="text-[22px] leading-[28px] font-bold tracking-[-0.02em]">
                Add products
              </h3>
              <p className="max-w-md text-[15px] leading-[24px] text-pretty text-muted-foreground">
                Photos, a price and stock for every size. Checkout holds stock
                so nothing oversells.
              </p>
            </div>

            <div
              aria-hidden="true"
              className="flex flex-col gap-4 sm:flex-row sm:items-stretch"
            >
              <div className="flex h-44 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#FFC800] sm:h-auto sm:w-[168px]">
                <div className="h-[132px] w-[36px] rotate-12 rounded-full bg-[#18191C]" />
              </div>
              <div className="flex-1 divide-y overflow-hidden rounded-2xl border bg-background text-sm">
                <div className="flex items-baseline justify-between gap-3 px-4 py-3.5">
                  <span className="font-semibold">Classic Deck</span>
                  <span className="font-mono font-medium tabular-nums">
                    $59.99
                  </span>
                </div>
                {variantRows.map((row) => (
                  <div
                    key={row.size}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span
                      className={
                        row.isSoldOut
                          ? "font-mono text-muted-foreground/70"
                          : "font-mono font-medium"
                      }
                    >
                      {row.size}
                    </span>
                    <span
                      className={
                        row.isSoldOut
                          ? "text-xs font-semibold text-destructive"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {row.stock}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </li>
        </ol>
      </div>
    </section>
  );
}
