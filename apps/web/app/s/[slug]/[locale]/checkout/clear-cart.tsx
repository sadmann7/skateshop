"use client";

import * as React from "react";

import { clearCheckedOutCart } from "../cart/actions";

interface ClearCartProps {
  slug: string;
  locale: string;
  sessionId: string;
}

export function ClearCart({ slug, locale, sessionId }: ClearCartProps) {
  React.useEffect(() => {
    React.startTransition(() => clearCheckedOutCart(slug, locale, sessionId));
  }, [slug, locale, sessionId]);

  return null;
}
