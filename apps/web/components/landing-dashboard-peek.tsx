import {
  ChevronsUpDownIcon,
  CreditCardIcon,
  LayoutGridIcon,
  PackageIcon,
  ReceiptTextIcon,
  SettingsIcon,
} from "lucide-react";

const navItems = [
  { label: "Overview", icon: LayoutGridIcon, badge: null, isActive: true },
  { label: "Products", icon: PackageIcon, badge: "4", isActive: false },
  { label: "Orders", icon: ReceiptTextIcon, badge: "2", isActive: false },
  { label: "Payments", icon: CreditCardIcon, badge: null, isActive: false },
  { label: "Settings", icon: SettingsIcon, badge: null, isActive: false },
];

const stats = [
  {
    label: "Sales",
    value: "$1,284.50",
    detail: "+18% from the 30 days before",
    isPositive: true,
  },
  {
    label: "Orders",
    value: "23",
    detail: "2 waiting on payment",
    isPositive: false,
  },
  {
    label: "Average order",
    value: "$55.85",
    detail: "1.4 items per order",
    isPositive: false,
  },
  {
    label: "Stripe balance",
    value: "$412.30",
    detail: "Next payout Dec 8",
    isPositive: false,
  },
];

const barHeights = [
  24, 42, 16, 48, 34, 0, 26, 56, 44, 18, 64, 38, 48, 28, 72, 42, 54, 46, 84, 58,
  74, 48, 92, 66,
];

export function LandingDashboardPeek({ rootDomain }: { rootDomain: string }) {
  return (
    <section aria-labelledby="dashboard-peek-heading" className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-10 px-4 pt-16 sm:px-6 sm:pt-24">
        <div className="flex flex-col items-center gap-3 text-center">
          <h2
            id="dashboard-peek-heading"
            className="text-3xl leading-[1.1] font-extrabold tracking-[-0.035em] text-balance font-stretch-expanded sm:text-[40px] sm:leading-[44px]"
          >
            Run every store from one place.
          </h2>
          <p className="max-w-[520px] text-base leading-[26px] text-pretty text-muted-foreground">
            Sales, orders, stock and payouts for each store, with a switcher
            when you run more than one.
          </p>
        </div>

        <div
          aria-hidden="true"
          className="w-full overflow-hidden rounded-t-2xl border border-b-0 bg-card shadow-lg"
        >
          <div className="grid md:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="hidden flex-col gap-5 border-e bg-background/60 p-4 md:flex">
              <div className="flex items-center justify-between gap-2 rounded-xl border bg-card px-2.5 py-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#FFC800] text-xs font-extrabold text-[#18191C]">
                    K
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">
                      Kickflip Supply
                    </p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      kickflip.{rootDomain}
                    </p>
                  </div>
                </div>
                <ChevronsUpDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
              </div>

              <ul className="flex flex-col gap-1 text-xs">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li
                      key={item.label}
                      className={
                        item.isActive
                          ? "flex items-center justify-between rounded-lg bg-muted px-2.5 py-2 font-medium text-foreground"
                          : "flex items-center justify-between rounded-lg px-2.5 py-2 text-muted-foreground"
                      }
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="size-3.5" />
                        {item.label}
                      </span>
                      {item.badge ? (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {item.badge}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </aside>

            <div className="flex min-w-0 flex-col gap-6 p-5 pb-8 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#FFC800] text-xs font-extrabold text-[#18191C] md:hidden">
                    K
                  </span>
                  <div>
                    <p className="text-lg font-bold tracking-tight sm:text-xl">
                      Overview
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Last 30 days · prices in USD
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium">
                  View store
                </span>
              </div>

              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="flex flex-col gap-1 bg-background p-3.5 sm:p-4"
                  >
                    <span className="text-xs text-muted-foreground">
                      {stat.label}
                    </span>
                    <span className="font-mono text-lg font-semibold tabular-nums sm:text-2xl">
                      {stat.value}
                    </span>
                    <span
                      className={
                        stat.isPositive
                          ? "text-[11px] font-medium text-success"
                          : "text-[11px] text-muted-foreground"
                      }
                    >
                      {stat.detail}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex h-24 items-end gap-1 sm:h-28 sm:gap-1.5">
                  {barHeights.map((height, index) => (
                    <div
                      key={index}
                      style={{ height: `${height}%` }}
                      className="flex-1 rounded-t-sm bg-muted"
                    />
                  ))}
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  Nov 6
                </span>
              </div>

              <div className="grid gap-6 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-semibold">Recent orders</span>
                    <span className="text-muted-foreground">View all</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t pt-2.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="font-mono font-semibold">#1023</span>
                      <span className="truncate text-muted-foreground">
                        Classic Deck 8.25″
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-warning">
                        <span className="size-1.5 rounded-full bg-warning" />
                        Pending
                      </span>
                      <span className="font-mono font-medium tabular-nums">
                        $59.99
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <span className="text-xs font-semibold">Needs attention</span>
                  <div className="border-t pt-2.5 text-xs">
                    <p className="font-medium">Classic Deck 8.5″ is sold out</p>
                    <p className="text-muted-foreground">
                      Restock it or hide the size.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
