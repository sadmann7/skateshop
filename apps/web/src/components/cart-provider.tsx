"use client";

import Link from "next/link";
import * as React from "react";

interface CartCountContextValue {
  pendingCount: number;
  addPendingCount: (delta: number) => void;
}

const CartCountContext = React.createContext<CartCountContextValue>({
  pendingCount: 0,
  addPendingCount: () => {},
});

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [pendingCount, addPendingCount] = React.useOptimistic(
    0,
    (current, delta: number) => current + delta,
  );

  return (
    <CartCountContext value={{ pendingCount, addPendingCount }}>
      {children}
    </CartCountContext>
  );
}

export function useCartCount() {
  return React.use(CartCountContext);
}

interface CartLinkProps {
  href: string;
  locale: string;
  label: string;
  labelOne: string;
  labelMany: string;
  count: number;
}

export function CartLink({
  href,
  locale,
  label,
  labelOne,
  labelMany,
  count,
}: CartLinkProps) {
  const { pendingCount } = useCartCount();
  const total = Math.max(count + pendingCount, 0);
  const numberFormat = new Intl.NumberFormat(locale);
  const formattedTotal = numberFormat.format(total);
  const name =
    total === 0
      ? label
      : (total === 1 ? labelOne : labelMany).replace("{count}", formattedTotal);
  const [lastTotal, setLastTotal] = React.useState(total);
  const [announcement, setAnnouncement] = React.useState("");
  if (total !== lastTotal) {
    setLastTotal(total);
    setAnnouncement(name);
  }

  return (
    <>
      <Link
        href={href}
        aria-label={name}
        className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-(--s-radius-button) text-(--s-header-fg) transition-colors hover:bg-(--s-header-hover) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          className="size-5 shrink-0"
        >
          <path
            strokeLinejoin="round"
            d="M4.5 6.5h11l-.8 9.2a1.5 1.5 0 0 1-1.5 1.3H6.8a1.5 1.5 0 0 1-1.5-1.3L4.5 6.5Z"
          />
          <path strokeLinecap="round" d="M7.5 8V5.5a2.5 2.5 0 0 1 5 0V8" />
        </svg>
        {total > 0 ? (
          <span
            aria-hidden="true"
            className="s-ui absolute -inset-e-0.5 top-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-(--s-header-fg) px-1 text-[11px]/none font-semibold text-(--s-header-bg) tabular-nums ring-2 ring-(--s-header-bg)"
          >
            {total > 99 ? `${numberFormat.format(99)}+` : formattedTotal}
          </span>
        ) : null}
      </Link>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </>
  );
}
