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
      return withNetworkFallback(() => addToCart(previous, formData), {
        error: "network" as const,
      });
    },
    null,
  );
  const addedAt = state && "status" in state ? state.at : null;
  const openedAtRef = React.useRef<number | null>(null);

  // The refreshed cart commits with the action's state, so opening here never shows the old cart.
  React.useLayoutEffect(() => {
    if (!opensSheet || addedAt === null || openedAtRef.current === addedAt) {
      return;
    }
    openedAtRef.current = addedAt;
    openSheet("added");
  }, [addedAt, opensSheet, openSheet]);
  return [state, formAction, isPending, opensSheet] as const;
}
