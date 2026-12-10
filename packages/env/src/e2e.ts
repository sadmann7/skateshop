import { createEnv } from "@t3-oss/env-core";
import * as z from "zod";

import { throwInvalidEnv } from "./target.ts";

const e2eShape = {
  E2E_PORT: z.coerce.number().int().positive().optional(),
  E2E_STRIPE_ACCOUNT_ID: z.string().optional(),
  E2E_STRIPE_WEBHOOK_MODE: z.enum(["cli", "signed"]).optional(),
  E2E_DISABLE_STRIPE_CLI: z.string().optional(),
};

export const e2eVariables = Object.keys(e2eShape);

/** Settings for the end-to-end tests, which `pnpm test:e2e` reads from `.env.local`. */
export const env = createEnv({
  server: e2eShape,
  runtimeEnv: { ...process.env },
  emptyStringAsUndefined: true,
  onValidationError: throwInvalidEnv,
});
