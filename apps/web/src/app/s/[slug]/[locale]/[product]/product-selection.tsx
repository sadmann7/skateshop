"use client";

import * as React from "react";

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
    variants.find(
      (variant) => variant.id === (selectedVariantId ?? defaultVariantId),
    ) ?? variants[0];

  if (!active) return null;

  return (
    <p className="text-2xl/8 font-medium tracking-[-0.02em] text-(--s-foreground) tabular-nums rtl:tracking-normal">
      <bdi dir="ltr">{active.price}</bdi>
    </p>
  );
}
