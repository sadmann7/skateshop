"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { cn } from "@skateshop/ui/lib/utils";
import { ChevronRightIcon, PlusIcon, WebhookIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { dialogClassName, EndpointForm } from "./endpoint-form";
import { EndpointStatus } from "./endpoint-status";

export interface EndpointListItem {
  id: string;
  url: string;
  description: string | null;
  eventCount: number;
  disabledReason: "owner" | "failing" | null;
}

export function NewEndpointButton({ slug }: { slug: string }) {
  const [formKey, setFormKey] = useState(0);
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) setFormKey((key) => key + 1);
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>
        <PlusIcon aria-hidden="true" />
        Add endpoint
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent className={dialogClassName}>
        <EndpointForm key={formKey} slug={slug} />
      </DialogContent>
    </Dialog>
  );
}

export function EndpointList({
  slug,
  endpoints,
}: {
  slug: string;
  endpoints: EndpointListItem[];
}) {
  if (endpoints.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <WebhookIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="flex max-w-sm flex-col gap-1">
          <h2 className="text-sm font-medium text-foreground">
            No endpoints yet
          </h2>
          <p className="text-sm leading-5 text-muted-foreground">
            Add the URL a tool gave you, such as a mailing list or accounting
            app, and choose the events it should get.
          </p>
        </div>
        <NewEndpointButton slug={slug} />
      </div>
    );
  }

  return (
    <section aria-labelledby="webhook-endpoints-heading">
      <h3 id="webhook-endpoints-heading" className="sr-only">
        Endpoints
      </h3>
      <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
        {endpoints.map((endpoint) => (
          <li key={endpoint.id}>
            <Link
              href={`/dashboard/${slug}/settings/developers/webhooks/${endpoint.id}`}
              className="flex items-center gap-4 px-4 py-3 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:-outline-offset-2 focus-visible:ring-inset"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  dir="ltr"
                  className={cn(
                    "truncate text-start font-mono text-[0.8125rem] leading-5",
                    endpoint.disabledReason
                      ? "text-muted-foreground"
                      : "text-foreground",
                  )}
                >
                  {endpoint.url}
                </span>
                <span className="truncate text-xs leading-4 text-muted-foreground">
                  {[
                    endpoint.description,
                    endpoint.eventCount === 1
                      ? "1 event"
                      : `${endpoint.eventCount} events`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <EndpointStatus disabledReason={endpoint.disabledReason} />
              <ChevronRightIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
