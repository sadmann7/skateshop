"use client";

import { ShoppingBagIcon } from "lucide-react";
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
      className="relative inline-flex size-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ShoppingBagIcon aria-hidden="true" className="size-5" />
      <span className="sr-only">{label}</span>
      {total > 0 ? (
        <span className="absolute -inset-e-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] leading-none font-bold text-primary-foreground tabular-nums">
          {total}
        </span>
      ) : null}
    </Link>
  );
}
