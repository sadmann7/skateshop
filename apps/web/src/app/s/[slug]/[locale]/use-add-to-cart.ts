"use client";

import * as React from "react";

import { useCartCount } from "@/components/cart-provider";

import { addToCart, type AddToCartState } from "./cart/actions";

export function useAddToCart() {
  const { addPendingCount } = useCartCount();
  return React.useActionState(
    (previous: AddToCartState | null, formData: FormData) => {
      addPendingCount(1);
      return addToCart(previous, formData);
    },
    null,
  );
}
