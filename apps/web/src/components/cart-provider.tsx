"use client";

import Link from "next/link";
import * as React from "react";

import { getDirection, type Locale } from "@/lib/locales";

interface CartCountContextValue {
  pendingCount: number;
  addPendingCount: (delta: number) => void;
  reportCount: (count: number, name: string) => void;
}

const CartCountContext = React.createContext<CartCountContextValue>({
  pendingCount: 0,
  addPendingCount: () => {},
  reportCount: () => {},
});

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [pendingCount, addPendingCount] = React.useOptimistic(
    0,
    (current, delta: number) => current + delta,
  );
  const [announcement, setAnnouncement] = React.useState("");
  const lastCountRef = React.useRef<number | null>(null);
  const reportCount = React.useCallback((count: number, name: string) => {
    if (lastCountRef.current !== null && lastCountRef.current !== count) {
      setAnnouncement(name);
    }
    lastCountRef.current = count;
  }, []);

  return (
    <CartCountContext value={{ pendingCount, addPendingCount, reportCount }}>
      {children}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </CartCountContext>
  );
}

export function useCartCount() {
  return React.use(CartCountContext);
}

type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & {
  other: string;
};

interface CartLinkProps {
  href: string;
  locale: Locale;
  label: string;
  labelWithCount: PluralForms;
  count: number;
  isPlaceholder?: boolean;
}

export function CartLink({
  href,
  locale,
  label,
  labelWithCount,
  count,
  isPlaceholder = false,
}: CartLinkProps) {
  const { pendingCount, reportCount } = useCartCount();
  const total = Math.max(count + pendingCount, 0);
  const numberFormat = new Intl.NumberFormat(
    getDirection(locale) === "rtl" ? "en-US" : locale,
  );
  const pluralRules = new Intl.PluralRules(locale);
  const getName = (value: number) =>
    (labelWithCount[pluralRules.select(value)] ?? labelWithCount.other).replace(
      "{count}",
      numberFormat.format(value),
    );
  const countName = getName(count);

  React.useEffect(() => {
    if (!isPlaceholder) reportCount(count, countName);
  }, [count, countName, isPlaceholder, reportCount]);

  return (
    <Link
      href={href}
      aria-label={total === 0 ? label : getName(total)}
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
          {numberFormat.format(Math.min(total, 99))}
          {total > 99 ? "+" : null}
        </span>
      ) : null}
    </Link>
  );
}
