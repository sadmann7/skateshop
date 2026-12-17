import type { Metadata } from "next";

import {
  getWebhookEndpoint,
  listWebhookDeliveries,
  maxDeliveryAttempts,
} from "@skateshop/db/webhooks";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import * as z from "zod";

import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";
import { scheduleWebhookDelivery } from "@/lib/webhook-delivery";

import { Skeleton } from "../../../../skeleton";
import { EndpointDetail } from "./endpoint-detail";

export const metadata: Metadata = { title: "Webhook endpoint" };

type EndpointPageProps =
  PageProps<"/dashboard/[slug]/settings/developers/webhooks/[endpointId]">;

export default function EndpointPage({ params }: EndpointPageProps) {
  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <Suspense
        fallback={
          <div aria-busy="true" className="flex flex-col gap-6">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-8 w-96 max-w-full" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        }
      >
        <Endpoint params={params} />
      </Suspense>
    </div>
  );
}

async function Endpoint({ params }: Pick<EndpointPageProps, "params">) {
  const { slug, endpointId } = await params;
  if (!z.uuid().safeParse(endpointId).success) notFound();
  const store = await requireStoreAccess(slug, "developers");
  const db = await getDb();
  const [endpoint, deliveries] = await Promise.all([
    getWebhookEndpoint(db, store.id, endpointId),
    listWebhookDeliveries(db, store.id, endpointId),
  ]);
  if (!endpoint) notFound();
  scheduleWebhookDelivery();

  return (
    <EndpointDetail
      slug={slug}
      maxAttempts={maxDeliveryAttempts}
      endpoint={{
        id: endpoint.id,
        url: endpoint.url,
        description: endpoint.description,
        events: endpoint.events,
        secret: endpoint.secret,
        apiVersion: endpoint.apiVersion,
        disabledReason: endpoint.disabledReason,
      }}
      deliveries={deliveries.map((delivery) => ({
        id: delivery.id,
        status: delivery.status,
        attempts: delivery.attempts,
        maxAttempts: delivery.maxAttempts,
        eventType: delivery.eventType,
        payload: JSON.stringify(delivery.payload, null, 2),
        lastStatusCode: delivery.lastStatusCode,
        lastError: delivery.lastError,
        lastResponseBody: delivery.lastResponseBody,
        lastDurationMs: delivery.lastDurationMs,
        createdAt: delivery.createdAt.toISOString(),
        lastAttemptAt: delivery.lastAttemptAt?.toISOString() ?? null,
        nextAttemptAt: delivery.nextAttemptAt.toISOString(),
      }))}
    />
  );
}
