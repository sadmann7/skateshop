import type { ApiKeyScope } from "@skateshop/db/schema";

import { maxApiPageSize } from "@skateshop/db/api";
import { type ApiCaller, authenticateApiKey } from "@skateshop/db/api-keys";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";

export type ApiErrorType =
  | "invalid_request"
  | "invalid_api_key"
  | "insufficient_scope"
  | "not_found"
  | "rate_limited"
  | "insufficient_stock";

const statuses: Record<ApiErrorType, number> = {
  invalid_request: 400,
  invalid_api_key: 401,
  insufficient_scope: 403,
  not_found: 404,
  rate_limited: 429,
  insufficient_stock: 409,
};

const messages: Record<ApiErrorType, string> = {
  invalid_request: "The request isn't valid.",
  invalid_api_key: "Send a valid API key as `Authorization: Bearer sks_…`.",
  insufficient_scope: "This API key doesn't have the scope this call needs.",
  not_found: "No such object in this store.",
  rate_limited: "Too many requests. Wait and try again.",
  insufficient_stock: "Stock can't go below zero.",
};

const noStore = { "cache-control": "no-store" };

export function apiError(
  type: ApiErrorType,
  message = messages[type],
  headers: Record<string, string> = {},
) {
  return Response.json(
    { error: { type, message } },
    { status: statuses[type], headers: { ...noStore, ...headers } },
  );
}

export function apiJson(body: unknown, init: { status?: number } = {}) {
  return Response.json(body, { status: init.status, headers: noStore });
}

function getBearerKey(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export async function authorizeApiRequest(
  request: Request,
  scope: ApiKeyScope,
): Promise<{ caller: ApiCaller } | { response: Response }> {
  const result = await authenticateApiKey(
    await getDb(),
    getBearerKey(request),
    scope,
    getClientIp(request.headers),
  );
  if (result.ok) return { caller: result.caller };
  if (result.error === "rate_limited") {
    return {
      response: apiError("rate_limited", undefined, {
        "retry-after": String(result.retryAfterSeconds),
      }),
    };
  }
  if (result.error === "insufficient_scope") {
    return {
      response: apiError(
        "insufficient_scope",
        `This API key needs the ${scope} scope for this call.`,
      ),
    };
  }
  return {
    response: apiError("invalid_api_key", undefined, {
      "www-authenticate": 'Bearer realm="skateshop"',
    }),
  };
}

export const apiId = z.uuid();

const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(maxApiPageSize).default(20),
  starting_after: apiId.optional(),
});

export function parseApiPage(searchParams: URLSearchParams) {
  const parsed = pageSchema.safeParse({
    limit: searchParams.get("limit") ?? undefined,
    starting_after: searchParams.get("starting_after") ?? undefined,
  });
  if (!parsed.success) return null;
  return {
    limit: parsed.data.limit,
    startingAfter: parsed.data.starting_after,
  };
}

export async function readApiJson<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.infer<Schema> | null> {
  const body: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  return parsed.success ? parsed.data : null;
}
