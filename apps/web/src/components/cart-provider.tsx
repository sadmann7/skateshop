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
  label: string;
  count: number;
}

export function CartLink({ href, label, count }: CartLinkProps) {
  const { pendingCount } = useCartCount();
  const total = Math.max(count + pendingCount, 0);

  return (
    <Link
      href={href}
      aria-label={total > 0 ? `${label} ${total}` : label}
      className="s-ui inline-flex h-11 min-w-11 items-center justify-end gap-1 rounded-(--s-radius-button) text-(--s-header-fg) transition-colors hover:text-(--s-header-fg) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none md:h-auto md:min-w-0 md:text-xs/5 md:text-(--s-header-muted) md:tabular-nums rtl:md:text-[13px]/5"
    >
      <span className="hidden md:inline">
        {label} ({total})
      </span>
      <span
        aria-hidden="true"
        className="inline-flex items-center gap-1 md:hidden"
      >
        <svg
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
          <span className="text-xs/4 font-medium tabular-nums">{total}</span>
        ) : null}
      </span>
    </Link>
  );
}
