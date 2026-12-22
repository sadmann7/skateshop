"use client";

import { useLandingStore } from "./landing-store";

const included = [
  "Free address, or a domain you own",
  "Product import from Shopify or CSV",
  "Stock counts and low stock emails",
  "Discount codes",
  "Gift cards sent by email",
  "Reviews from verified buyers",
  "Shipping rates and local pickup",
  "Packing slips and tracking",
  "Refunds from the order page",
  "Order emails to you and the buyer",
  "Sales analytics",
  "Blog, pages and store policies",
  "Logins for your team",
  "Up to three stores per account",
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
          {included.map((item) => (
            <li
              key={item}
              className="flex justify-between gap-4 py-0.5 leading-5"
            >
              <span>{item}</span>
              <span className="shrink-0 tabular-nums">$0.00</span>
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
