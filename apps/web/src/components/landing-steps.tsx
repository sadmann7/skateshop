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
    <section aria-labelledby="how-a-store-opens">
      <div className="mx-auto flex max-w-360 flex-col gap-6 px-4 pt-6 pb-14 sm:px-6 lg:gap-12 lg:py-24">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
          <h2
            id="how-a-store-opens"
            className="text-4xl leading-9.5 font-[450] tracking-[-0.06em] text-foreground lg:max-w-160 lg:text-[56px] lg:leading-14"
          >
            Open a store in four steps.
          </h2>
          <p className="text-[15px] leading-5.5 text-muted-foreground lg:max-w-105 lg:text-base lg:leading-6">
            <span className="text-foreground">
              No code and no theme to install.
            </span>{" "}
            Every store runs on the same template; you bring the name, the color
            and the products.
          </p>
        </div>

        <ol role="list" className="grid gap-3 lg:grid-cols-12 lg:gap-4">
          <li className="flex flex-col justify-between gap-5 rounded-xl bg-card p-5 shadow-edge lg:col-span-7 lg:min-h-75 lg:gap-6 lg:p-7">
            <div className="flex flex-col gap-1.5 lg:gap-2">
              <span
                aria-hidden="true"
                className="font-mono text-xs leading-4 text-muted-foreground"
              >
                01
              </span>
              <h3 className="text-lg leading-6 font-medium tracking-[-0.012em] text-foreground lg:text-xl lg:leading-7">
                Pick its address
              </h3>
              <p className="text-sm leading-5 text-soft-foreground">
                Name the store and claim a subdomain. Its country sets the
                currency.
              </p>
            </div>

            <div
              aria-hidden="true"
              className="flex flex-wrap items-center gap-2"
            >
              <div className="flex h-9 w-full items-center justify-between gap-2 rounded-lg ps-3 pe-1.5 ring-1 ring-input ring-inset sm:w-90 sm:shrink-0">
                <span className="min-w-0 truncate font-mono text-[13px] leading-4">
                  <span className="text-foreground">kickflip</span>
                  <span className="text-muted-foreground">.{rootDomain}</span>
                </span>
                <span className="inline-flex h-5.5 shrink-0 items-center rounded-full px-2 text-xs font-medium text-soft-foreground ring-1 ring-border dark:ring-inset">
                  Available
                </span>
              </div>
              <span className="hidden h-7 items-center rounded-full bg-secondary px-2.5 text-xs text-soft-foreground lg:inline-flex">
                Country: United States
              </span>
              <span className="hidden h-7 items-center rounded-full bg-secondary px-2.5 text-xs text-soft-foreground lg:inline-flex">
                Currency: USD
              </span>
            </div>
          </li>

          <li className="flex flex-col justify-between gap-5 rounded-xl bg-card p-5 shadow-edge lg:col-span-5 lg:min-h-75 lg:gap-6 lg:p-7">
            <div className="flex flex-col gap-1.5 lg:gap-2">
              <span
                aria-hidden="true"
                className="font-mono text-xs leading-4 text-muted-foreground"
              >
                02
              </span>
              <h3 className="text-lg leading-6 font-medium tracking-[-0.012em] text-foreground lg:text-xl lg:leading-7">
                Choose its languages
              </h3>
              <p className="text-sm leading-5 text-soft-foreground">
                English, Spanish, German or Arabic, right to left included.
              </p>
            </div>

            <div aria-hidden="true" className="flex flex-col">
              {languageSamples.map((sample) => (
                <div
                  key={sample.code}
                  className={
                    sample.isActive
                      ? "flex items-center justify-between rounded-md bg-secondary px-2 py-1.5"
                      : sample.isRtl
                        ? "flex flex-row-reverse items-center justify-between px-2 py-1.5"
                        : "flex items-center justify-between px-2 py-1.5"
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
                    className={
                      sample.isActive
                        ? "text-[13px] leading-5 text-foreground"
                        : "text-[13px] leading-5 text-soft-foreground"
                    }
                  >
                    {sample.label}
                  </span>
                  <span
                    className={
                      sample.isActive
                        ? "font-mono text-xs leading-5 text-soft-foreground"
                        : "font-mono text-xs leading-5 text-muted-foreground"
                    }
                  >
                    {sample.code}
                  </span>
                </div>
              ))}
            </div>
          </li>

          <li className="flex flex-col justify-between gap-5 rounded-xl bg-card p-5 shadow-edge lg:col-span-5 lg:min-h-75 lg:gap-6 lg:p-7">
            <div className="flex flex-col gap-1.5 lg:gap-2">
              <span
                aria-hidden="true"
                className="font-mono text-xs leading-4 text-muted-foreground"
              >
                03
              </span>
              <h3 className="text-lg leading-6 font-medium tracking-[-0.012em] text-foreground lg:text-xl lg:leading-7">
                Connect Stripe
              </h3>
              <p className="text-sm leading-5 text-soft-foreground">
                The store gets its own Stripe account. Money goes straight to
                it.
              </p>
            </div>

            <div aria-hidden="true" className="flex flex-col">
              <div className="flex items-baseline justify-between pb-2 lg:pb-2.5">
                <span className="text-[13px] leading-4 text-muted-foreground">
                  Paid out this month
                </span>
                <span className="text-[22px] leading-7 font-medium tracking-[-0.03em] text-foreground tabular-nums lg:text-2xl lg:leading-7.5">
                  $1,284.50
                </span>
              </div>
              <div className="flex items-center justify-between border-t py-1.5 lg:pt-2.5 lg:pb-1">
                <span className="text-[13px] leading-5 text-soft-foreground lg:text-muted-foreground">
                  Card payments
                </span>
                <span className="inline-flex items-center gap-1.5 text-[13px] leading-5 text-soft-foreground">
                  <span className="size-1.5 shrink-0 rounded-full bg-success" />
                  Active
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 border-t py-1.5 lg:border-t-0 lg:pt-1.5 lg:pb-0">
                <span className="text-[13px] leading-5 text-soft-foreground lg:text-muted-foreground">
                  Payouts
                </span>
                <span className="font-mono text-xs leading-5 text-soft-foreground">
                  •••• 6789 · daily
                </span>
              </div>
            </div>
          </li>

          <li className="flex flex-col justify-between gap-5 rounded-xl bg-card p-5 shadow-edge lg:col-span-7 lg:min-h-75 lg:flex-row lg:gap-7 lg:p-7">
            <div className="flex flex-col gap-1.5 lg:w-56 lg:shrink-0 lg:gap-2 xl:w-75">
              <span
                aria-hidden="true"
                className="font-mono text-xs leading-4 text-muted-foreground"
              >
                04
              </span>
              <h3 className="text-lg leading-6 font-medium tracking-[-0.012em] text-foreground lg:text-xl lg:leading-7">
                Add products
              </h3>
              <p className="text-sm leading-5 text-soft-foreground">
                Photos, a price and stock for every size. Checkout holds stock
                so nothing oversells.
              </p>
            </div>

            <div aria-hidden="true" className="flex flex-1 items-end gap-4">
              <div className="hidden h-40 w-30 shrink-0 items-center justify-center rounded-lg bg-secondary ring-1 ring-border xl:flex dark:ring-inset">
                <svg viewBox="0 0 120 160" className="size-full">
                  <rect
                    x="47"
                    y="20"
                    width="26"
                    height="120"
                    rx="13"
                    fill="#C9A46C"
                    transform="rotate(-14 60 80)"
                  />
                </svg>
              </div>
              <div className="flex flex-1 flex-col">
                <div className="flex justify-between gap-3 pb-1.5 text-[13px] leading-5 text-foreground lg:pb-2">
                  <span className="font-medium">Classic Deck</span>
                  <span className="tabular-nums">$59.99</span>
                </div>
                {variantRows.map((row) => (
                  <div
                    key={row.size}
                    className="flex items-center justify-between gap-3 border-t py-1.5 text-[13px] leading-5"
                  >
                    <span className="text-soft-foreground">{row.size}</span>
                    {row.isSoldOut ? (
                      <span className="inline-flex items-center gap-1.5 text-soft-foreground">
                        <span className="size-1.5 shrink-0 rounded-full bg-destructive" />
                        {row.stock}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{row.stock}</span>
                    )}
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
