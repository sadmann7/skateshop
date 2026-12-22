"use client";

import { useLandingStore } from "./landing-store";

const included = [
  {
    label: "Website",
    details: "Free address or a domain you own, blog, pages, store policies",
  },
  {
    label: "Products",
    details: "Import from Shopify or CSV, stock counts, low stock emails",
  },
  {
    label: "Marketing",
    details: "Discount codes, emailed gift cards, verified buyer reviews",
  },
  {
    label: "Shipping",
    details: "Rates, local pickup, packing slips, tracking",
  },
  {
    label: "Orders",
    details: "Refunds from the order page, emails to you and the buyer",
  },
  {
    label: "Account",
    details: "Up to three stores, team logins, sales analytics",
  },
];

export function FeatureReceipt({ domain }: { domain: string }) {
  const { storeName, slug } = useLandingStore();
  return (
    <div className="landing-receipt-edge">
      <div className="landing-receipt font-mono text-sm/6 sm:text-[15px]/6.5">
        <p className="text-center text-base font-medium">
          <bdi className="wrap-anywhere">{storeName}</bdi>
        </p>
        <p translate="no" className="text-center break-all">
          {slug}.{domain}
        </p>
        <ul className="mt-4 border-t border-dashed border-current pt-3">
          {included.map(({ label, details }) => (
            <li key={label} className="py-2">
              <p className="flex justify-between gap-4 text-base/6 font-medium">
                <span>{label}</span>
                <span className="tabular-nums">$0.00</span>
              </p>
              <p className="max-w-[44ch] font-sans text-[15px]/5.5 text-pretty">
                {details}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex justify-between gap-4 border-t border-dashed border-current pt-3 text-lg/7 font-medium">
          <span>Total per month</span>
          <span className="tabular-nums">$0.00</span>
        </p>
      </div>
    </div>
  );
}
