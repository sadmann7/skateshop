import type { StandardSchemaV1 } from "@t3-oss/env-core";

import * as z from "zod";

export type EnvTarget = "production" | "preview" | "development" | "other";

type RuntimeEnv = Record<string, string | undefined>;

export function getEnvTarget(runtimeEnv: RuntimeEnv): EnvTarget {
  const vercelEnv = runtimeEnv.VERCEL_ENV;
  if (vercelEnv === "production" || vercelEnv === "preview") return vercelEnv;
  if (vercelEnv === "development" || runtimeEnv.NODE_ENV === "development") {
    return "development";
  }
  return "other";
}

export function requiredIn<Schema extends z.ZodType<string>>(
  target: EnvTarget,
  targets: EnvTarget[],
  schema: Schema,
) {
  const optional = schema.optional();
  if (!targets.includes(target)) return optional;
  const required = z
    .custom((value) => value !== undefined, {
      error: `is required in ${target}.`,
    })
    .pipe(schema);
  return required as unknown as typeof optional;
}

export function formatIssues(issues: readonly StandardSchemaV1.Issue[]) {
  const lines = issues.map((issue) => {
    const name = issue.path
      ?.map((segment) =>
        typeof segment === "object" ? String(segment.key) : String(segment),
      )
      .join(".");
    return `- ${name || "env"}: ${issue.message}`;
  });
  return `Invalid environment variables:\n${lines.join("\n")}`;
}

export function throwInvalidEnv(
  issues: readonly StandardSchemaV1.Issue[],
): never {
  throw new Error(formatIssues(issues));
}
