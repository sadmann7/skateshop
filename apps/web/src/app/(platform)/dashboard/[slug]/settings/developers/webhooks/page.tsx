import type { Metadata } from "next";

import { listWebhookEndpoints } from "@skateshop/db/webhooks";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";

import { Skeleton } from "../../../skeleton";
import { SettingsHeader } from "../../settings-header";
import { EndpointList, NewEndpointButton } from "./endpoint-list";

export const metadata: Metadata = { title: "Webhooks" };

type WebhooksPageProps =
  PageProps<"/dashboard/[slug]/settings/developers/webhooks">;

const description =
  "Tell other tools the moment something happens in this store, such as a paid order.";

export default function WebhooksPage({ params }: WebhooksPageProps) {
  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <Suspense
        fallback={
          <>
            <SettingsHeader
              title="Webhooks"
              description={description}
              actions={<Skeleton className="h-8 w-32 rounded-md" />}
            />
            <Skeleton aria-busy="true" className="h-40 w-full rounded-xl" />
          </>
        }
      >
        <Webhooks params={params} />
      </Suspense>
    </div>
  );
}

async function Webhooks({ params }: Pick<WebhooksPageProps, "params">) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "developers");
  const endpoints = await listWebhookEndpoints(await getDb(), store.id);

  return (
    <>
      <SettingsHeader
        title="Webhooks"
        description={description}
        actions={
          endpoints.length > 0 ? <NewEndpointButton slug={slug} /> : null
        }
      />
      <EndpointList
        slug={slug}
        endpoints={endpoints.map((endpoint) => ({
          id: endpoint.id,
          url: endpoint.url,
          description: endpoint.description,
          eventCount: endpoint.events.length,
          disabledReason: endpoint.disabledReason,
        }))}
      />
    </>
  );
}
