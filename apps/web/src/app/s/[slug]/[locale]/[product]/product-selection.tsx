"use client";

import { useSearchParams } from "next/navigation";
import * as React from "react";

import { variantParam, withVariant } from "@/lib/variant-link";

interface ProductSelectionContextValue {
  selectedVariantId: string | null;
  onSelectVariant: (variantId: string | null) => void;
}

const ProductSelectionContext =
  React.createContext<ProductSelectionContextValue>({
    selectedVariantId: null,
    onSelectVariant: () => {},
  });

export function ProductSelectionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [selectedVariantId, setSelectedVariantId] = React.useState<
    string | null
  >(null);

  return (
    <ProductSelectionContext
      value={{
        selectedVariantId,
        onSelectVariant: setSelectedVariantId,
      }}
    >
      {children}
    </ProductSelectionContext>
  );
}

function getAddress() {
  return window.location.pathname + window.location.search;
}

export function LinkedProductSelectionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // The address holds the choice; this shows it while the address updates.
  const [selectedVariantId, setSelectedVariantId] = React.useOptimistic<
    string | null
  >(null);

  const shownAddress = React.useRef<string | null>(null);

  // After replaceState, Next scrolls to the top on the next server response,
  // such as a cart action's. That happens later in this commit, so the
  // microtask puts the buyer back before anything paints. A page opened or
  // returned to has no shown address yet, so its scroll stays with Next.
  React.useLayoutEffect(() => {
    const address = getAddress();
    if (shownAddress.current === address) {
      const top = window.scrollY;
      queueMicrotask(() => window.scrollTo({ top, behavior: "instant" }));
    }
    shownAddress.current = address;
  });

  React.useLayoutEffect(() => {
    return () => {
      shownAddress.current = null;
    };
  }, []);

  function onSelectVariant(variantId: string | null) {
    if (variantId === null) return;
    React.startTransition(() => {
      setSelectedVariantId(variantId);
      window.history.replaceState(
        null,
        "",
        withVariant(window.location.href, variantId),
      );
      shownAddress.current = getAddress();
    });
  }

  return (
    <ProductSelectionContext value={{ selectedVariantId, onSelectVariant }}>
      {children}
    </ProductSelectionContext>
  );
}

// Reading the address outside Suspense would take the product page out of the
// static shell, so only the parts that wait for live stock go in here.
export function LinkedProductSelection({
  children,
}: {
  children: React.ReactNode;
}) {
  const linkedVariantId = useSearchParams().get(variantParam) || null;
  const { selectedVariantId, onSelectVariant } = useProductSelection();

  return (
    <ProductSelectionContext
      value={{
        selectedVariantId: selectedVariantId ?? linkedVariantId,
        onSelectVariant,
      }}
    >
      {children}
    </ProductSelectionContext>
  );
}

export function useProductSelection() {
  return React.use(ProductSelectionContext);
}

interface ProductPriceDisplayProps {
  variants: { id: string; price: string }[];
  defaultVariantId?: string | null;
}

export function ProductPriceDisplay({
  variants,
  defaultVariantId = null,
}: ProductPriceDisplayProps) {
  const { selectedVariantId } = useProductSelection();
  const active =
    variants.find((variant) => variant.id === selectedVariantId) ??
    variants.find((variant) => variant.id === defaultVariantId) ??
    variants[0];

  if (!active) return null;

  return (
    <p className="text-2xl/8 font-medium tracking-[-0.02em] text-(--s-foreground) tabular-nums rtl:tracking-normal">
      <bdi dir="ltr">{active.price}</bdi>
    </p>
  );
}
