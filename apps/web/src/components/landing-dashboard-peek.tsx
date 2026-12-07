const navItems = [
  { label: "Overview", badge: null, isActive: true },
  { label: "Products", badge: "4", isActive: false },
  { label: "Orders", badge: "2", isActive: false },
  { label: "Payments", badge: null, isActive: false },
  { label: "Settings", badge: null, isActive: false },
];

const stats = [
  {
    label: "Sales",
    value: "$1,284.50",
    detail: "+18% from the 30 days before",
    cellClassName: "border-e border-b lg:border-b-0",
  },
  {
    label: "Orders",
    value: "23",
    detail: "2 waiting on payment",
    cellClassName: "border-b lg:border-e lg:border-b-0",
  },
  {
    label: "Average order",
    value: "$55.85",
    detail: null,
    cellClassName: "border-e",
  },
  {
    label: "Stripe balance",
    value: "$412.30",
    detail: "Next payout Dec 8",
    cellClassName: "",
  },
];

const recentOrders = [
  {
    id: "#1023",
    item: "Classic Deck 8.25″",
    shortItem: "Classic Deck",
    status: "Pending",
    dotClassName: "bg-warning",
    amount: "$59.99",
    isDesktopOnly: false,
  },
  {
    id: "#1022",
    item: "Street Wheels 52mm · 2 items",
    shortItem: "Street Wheels",
    status: "Paid",
    dotClassName: "bg-success",
    amount: "$84.00",
    isDesktopOnly: false,
  },
  {
    id: "#1021",
    item: "Hardware Kit 7/8″",
    shortItem: "Hardware Kit",
    status: "Paid",
    dotClassName: "bg-success",
    amount: "$12.00",
    isDesktopOnly: true,
  },
];

export function LandingDashboardPeek() {
  return (
    <section aria-labelledby="dashboard-peek-heading">
      <div className="mx-auto flex max-w-360 flex-col gap-6 px-4 pb-14 sm:px-6 lg:gap-12 lg:pb-24">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
          <h2
            id="dashboard-peek-heading"
            className="text-4xl leading-9.5 font-[450] tracking-[-0.06em] text-foreground lg:max-w-205 lg:text-[56px] lg:leading-14"
          >
            Run every store from one place.
          </h2>
          <p className="text-[15px] leading-5.5 text-muted-foreground lg:max-w-105 lg:text-base lg:leading-6">
            <span className="text-foreground">
              Sales, orders, stock and payouts for each store,
            </span>{" "}
            with a switcher when you run more than one.
          </p>
        </div>

        <div
          aria-hidden="true"
          className="w-full overflow-hidden rounded-xl bg-card shadow-edge lg:flex lg:shadow-edge-popover lg:dark:shadow-edge"
        >
          <aside className="hidden w-55 shrink-0 flex-col gap-0.5 border-e p-3 lg:flex">
            <div className="mb-2 flex items-center gap-2 px-2 py-1.5">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-[#FFC800] text-[11px] font-medium text-[#0A0A0A]">
                K
              </span>
              <span className="truncate text-[13px] leading-5 font-medium text-foreground">
                Kickflip Supply
              </span>
            </div>

            <ul className="flex flex-col gap-0.5">
              {navItems.map((item) => (
                <li
                  key={item.label}
                  className={
                    item.isActive
                      ? "rounded-md bg-secondary px-2 py-1.25 text-[13px] leading-5 font-medium text-foreground"
                      : "flex items-center justify-between px-2 py-1.25 text-[13px] leading-5 text-soft-foreground"
                  }
                >
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span className="text-muted-foreground">{item.badge}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 lg:gap-6 lg:px-8 lg:py-7">
            <div className="flex items-center gap-2 lg:hidden">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-[#FFC800] text-[11px] font-medium text-[#0A0A0A]">
                K
              </span>
              <span className="text-[13px] leading-5 font-medium text-foreground">
                Kickflip Supply
              </span>
              <span className="text-[13px] leading-5 text-muted-foreground">
                · Overview
              </span>
            </div>

            <div className="hidden items-end justify-between gap-3 lg:flex">
              <div className="flex flex-col gap-0.5">
                <p className="text-xl leading-7 font-medium tracking-[-0.012em] text-foreground">
                  Overview
                </p>
                <p className="text-[13px] leading-5 text-muted-foreground">
                  Last 30 days · prices in USD
                </p>
              </div>
              <span className="inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-[13px] font-medium text-foreground ring-1 ring-border dark:ring-inset">
                View store
              </span>
            </div>

            <div className="grid grid-cols-2 overflow-hidden rounded-lg ring-1 ring-border lg:grid-cols-4 dark:ring-inset">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className={`flex flex-col gap-0.5 p-3 lg:gap-1 lg:p-4 ${stat.cellClassName}`}
                >
                  <span className="text-xs leading-4 text-muted-foreground lg:text-[13px]">
                    {stat.label}
                  </span>
                  <span className="text-xl leading-7 font-medium tracking-[-0.03em] text-foreground tabular-nums lg:text-2xl lg:leading-8">
                    {stat.value}
                  </span>
                  {stat.detail ? (
                    <span className="hidden text-xs leading-4 text-muted-foreground lg:block">
                      {stat.detail}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="flex flex-col">
              <div className="flex items-center justify-between pb-1.5 text-[13px] leading-5 text-muted-foreground lg:py-1.5">
                <span>Recent orders</span>
                <span className="hidden lg:inline">View all</span>
              </div>
              {recentOrders.map((order) => (
                <div
                  key={order.id}
                  className={
                    order.isDesktopOnly
                      ? "hidden h-9 items-center gap-4 border-t lg:flex"
                      : "flex h-10 items-center gap-2.5 border-t lg:h-9 lg:gap-4"
                  }
                >
                  <span className="w-11 shrink-0 font-mono text-xs leading-5 text-soft-foreground lg:w-14">
                    {order.id}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] leading-5 text-foreground">
                    <span className="lg:hidden">{order.shortItem}</span>
                    <span className="hidden lg:inline">{order.item}</span>
                  </span>
                  <span className="inline-flex h-5.5 shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-soft-foreground ring-1 ring-border dark:ring-inset">
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${order.dotClassName}`}
                    />
                    {order.status}
                  </span>
                  <span className="w-13 shrink-0 text-end text-[13px] leading-5 text-foreground tabular-nums lg:w-18">
                    {order.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
