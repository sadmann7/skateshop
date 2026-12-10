import * as z from "zod";

import { type EnvTarget, requiredIn } from "./target.ts";

export function createClientShape(target: EnvTarget) {
  const string = z.string();
  return {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: requiredIn(
      target,
      ["production", "preview"],
      string,
    ),
    NEXT_PUBLIC_CLERK_SIGN_IN_URL: string.optional(),
    NEXT_PUBLIC_CLERK_SIGN_UP_URL: string.optional(),
    NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL: string.optional(),
    NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL: string.optional(),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: requiredIn(
      target,
      ["production", "preview"],
      string,
    ),
  };
}
