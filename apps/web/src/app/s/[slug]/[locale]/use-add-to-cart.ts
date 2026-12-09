"use client";

import * as React from "react";

import { useCartCount } from "@/components/cart-provider";
import { withNetworkFallback } from "@/lib/store-action";

import { addToCart, type AddToCartState } from "./cart/actions";

export function useAddToCart() {
  const { addPendingCount, hasSheet, opensSheetOnAdd, openSheet } =
    useCartCount();
  const opensSheet = hasSheet && opensSheetOnAdd;
  const [state, formAction, isPending] = React.useActionState(
    async (previous: AddToCartState | null, formData: FormData) => {
      addPendingCount(1);
      const result = await withNetworkFallback(
        () => addToCart(previous, formData),
        { error: "network" as const },
      );
      if (opensSheet && "status" in result) {
        openSheet("added");
      }
      return result;
    },
    null,
  );
  return [state, formAction, isPending, opensSheet] as const;
}
