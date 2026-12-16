import type { Metadata } from "next";

import { listApiKeys } from "@skateshop/db/api-keys";
import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getSiteUrl } from "@/lib/site";

import { PageHeader } from "../../page-header";
import { Skeleton } from "../../skeleton";
import { BackToSettings } from "../back-to-settings";
import { CopyButton } from "../copy-button";
import { ApiKeyList, NewApiKeyButton } from "./api-key-list";

export const metadata: Metadata = { title: "API keys" };

type ApiKeysPageProps = PageProps<"/dashboard/[slug]/settings/api-keys">;

const description =
  "Keys let other tools, such as shipping or accounting apps, read and update this store.";

const endpoints = [
  ["GET", "/products", "products:read"],
  ["GET", "/products/{id}", "products:read"],
  ["POST", "/variants/{id}/inventory", "products:write"],
  ["GET", "/orders", "orders:read"],
  ["GET", "/orders/{id}", "orders:read"],
  ["POST", "/orders/{id}/fulfillment", "orders:write"],
] as const;

export default function ApiKeysPage({ params }: ApiKeysPageProps) {
  const baseUrl = new URL("/api/v1", getSiteUrl()).toString();

  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <BackToSettings />
      <Suspense
        fallback={
          <>
            <PageHeader
              title="API keys"
              description={description}
              actions={<Skeleton className="h-8 w-22 rounded-md" />}
            />
            <Skeleton aria-busy="true" className="h-40 w-full rounded-xl" />
          </>
        }
      >
        <ApiKeys params={params} />
      </Suspense>

      <section
        aria-labelledby="api-usage-heading"
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <div className="border-b border-border px-5 py-4">
          <h2
            id="api-usage-heading"
            className="text-sm leading-4.5 font-medium text-foreground"
          >
            Using the API
          </h2>
          <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
            Send the key as a bearer token. Each key can make 120 requests a
            minute.
          </p>
        </div>
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2">
            <code
              dir="ltr"
              className="min-w-0 flex-1 truncate font-mono text-xs"
            >
              curl {baseUrl}/orders -H &quot;Authorization: Bearer sks_…&quot;
            </code>
            <CopyButton
              value={`curl ${baseUrl}/orders -H "Authorization: Bearer $SKATESHOP_API_KEY"`}
              label="example request"
            />
          </div>
          <table className="w-full text-start text-[0.8125rem] leading-5">
            <caption className="sr-only">Endpoints</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="pb-1.5 text-start font-normal">
                  Endpoint
                </th>
                <th scope="col" className="pb-1.5 text-end font-normal">
                  Scope
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {endpoints.map(([method, path, scope]) => (
                <tr key={`${method} ${path}`}>
                  <td dir="ltr" className="py-1.5 font-mono text-xs">
                    <span className="inline-block w-11 text-muted-foreground">
                      {method}
                    </span>
                    {path}
                  </td>
                  <td
                    dir="ltr"
                    className="py-1.5 text-end font-mono text-xs text-muted-foreground"
                  >
                    {scope}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Main>
  );
}

async function ApiKeys({ params }: Pick<ApiKeysPageProps, "params">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const keys = await listApiKeys(await getDb(), store.id);

  return (
    <>
      <PageHeader
        title="API keys"
        description={description}
        actions={keys.length > 0 ? <NewApiKeyButton slug={slug} /> : null}
      />
      <ApiKeyList
        slug={slug}
        keys={keys.map((key) => ({
          ...key,
          createdAt: key.createdAt.toISOString(),
          lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
          revokedAt: key.revokedAt?.toISOString() ?? null,
        }))}
      />
    </>
  );
}
