import { createEnv } from "@t3-oss/env-nextjs";
import * as z from "zod";

import { getEnvTarget, requiredIn, throwInvalidEnv } from "./target.ts";

const target = getEnvTarget({
  VERCEL_ENV: process.env.VERCEL_ENV,
  NODE_ENV: process.env.NODE_ENV,
});
const string = z.string();

const clientShape = {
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

export const clientVariables = Object.keys(clientShape);

/** Public `NEXT_PUBLIC_*` variables, safe to read in client components. */
export const env = createEnv({
  client: clientShape,
  runtimeEnv: {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    NEXT_PUBLIC_CLERK_SIGN_IN_URL: process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL,
    NEXT_PUBLIC_CLERK_SIGN_UP_URL: process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL,
    NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL:
      process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL,
    NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL:
      process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  },
  emptyStringAsUndefined: true,
  skipValidation: Boolean(process.env.SKIP_ENV_VALIDATION),
  onValidationError: throwInvalidEnv,
});
