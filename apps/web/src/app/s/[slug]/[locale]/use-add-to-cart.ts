"use client";

import * as React from "react";

import { useCartCount } from "@/components/cart-provider";
import { withNetworkFallback } from "@/lib/store-action";

import { addToCart, type AddToCartState } from "./cart/actions";

export function useAddToCart() {
  const { addPendingCount } = useCartCount();
  return React.useActionState(
    (previous: AddToCartState | null, formData: FormData) => {
      addPendingCount(1);
      return withNetworkFallback(() => addToCart(previous, formData), {
        error: "network" as const,
      });
    },
    null,
  );
}
