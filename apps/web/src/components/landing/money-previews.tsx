import { cn } from "@skateshop/ui/lib/utils";

const payouts = [
  { date: "Dec 7", amount: "$412.30", status: "On the way" },
  { date: "Dec 6", amount: "$238.97", status: "Paid" },
  { date: "Dec 5", amount: "$633.23", status: "Paid" },
];

export function PayoutPreview() {
  return (
    <div className="flex flex-col rounded-xl bg-card shadow-edge">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <div className="flex flex-col">
          <span className="text-sm font-medium">Kickflip Supply</span>
          <span className="text-[13px] text-muted-foreground">
            Its own Stripe account
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs text-soft-foreground shadow-edge">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-success"
          />
          Card payments on
        </span>
      </div>
      <div className="flex flex-col gap-1 px-5 pt-5 pb-4">
        <span className="text-[13px] text-muted-foreground">
          Paid out in the last 30 days
        </span>
        <span className="text-[32px]/9 font-[450] tracking-[-0.04em] tabular-nums">
          $1,284.50
        </span>
      </div>
      <table className="w-full text-sm">
        <caption className="sr-only">Recent payouts</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Amount</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {payouts.map((payout) => (
            <tr key={payout.date} className="border-t">
              <td className="py-2.5 ps-5 text-soft-foreground">
                {payout.date}
              </td>
              <td className="py-2.5 tabular-nums">{payout.amount}</td>
              <td className="py-2.5 pe-5 text-end text-muted-foreground">
                {payout.status === "On the way"
                  ? "On the way to ••6789"
                  : "In the bank"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const sizes = [
  { name: '8.0"', stock: "12 in stock" },
  { name: '8.25"', stock: "1 left, 1 held at checkout", isHeld: true },
  { name: '8.5"', stock: "Sold out", isSoldOut: true },
];

export function StockPreview() {
  return (
    <div className="flex flex-col rounded-xl bg-card shadow-edge">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <div className="flex flex-col">
          <span className="text-sm font-medium">Classic Deck</span>
          <span className="text-[13px] text-muted-foreground">
            Stock by size
          </span>
        </div>
        <span className="text-sm tabular-nums">$59.99</span>
      </div>
      <table className="w-full text-sm">
        <caption className="sr-only">Classic Deck stock by size</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Size</th>
            <th scope="col">Stock</th>
          </tr>
        </thead>
        <tbody>
          {sizes.map((size) => (
            <tr key={size.name} className="border-b last:border-b-0">
              <td className="py-3 ps-5 tabular-nums">{size.name}</td>
              <td
                className={cn(
                  "py-3 pe-5 text-end",
                  size.isSoldOut
                    ? "text-muted-foreground"
                    : "text-soft-foreground",
                )}
              >
                {size.isHeld ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full bg-warning"
                    />
                    {size.stock}
                  </span>
                ) : (
                  size.stock
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-auto border-t px-5 py-3 text-[13px] text-muted-foreground">
        A size is held until the buyer pays or checkout expires.
      </p>
    </div>
  );
}
