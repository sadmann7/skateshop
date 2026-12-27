"use client";

import type { WebhookEventType } from "@skateshop/db/schema";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@skateshop/ui/components/alert-dialog";
import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
} from "@skateshop/ui/components/dialog";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { cn } from "@skateshop/ui/lib/utils";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EllipsisIcon,
  EyeIcon,
  EyeOffIcon,
  SendIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";

import { CopyButton } from "../../../copy-button";
import {
  deleteEndpointAction,
  resendDeliveryAction,
  rotateSecretAction,
  sendTestEventAction,
  setEndpointEnabledAction,
  type WebhookActionResult,
} from "../actions";
import { dialogClassName, EndpointForm } from "../endpoint-form";
import { EndpointStatus } from "../endpoint-status";

interface Delivery {
  id: string;
  status: "pending" | "succeeded" | "failed";
  attempts: number;
  maxAttempts: number;
  eventType: WebhookEventType;
  payload: string;
  lastStatusCode: number | null;
  lastError: string | null;
  lastResponseBody: string | null;
  lastDurationMs: number | null;
  createdAt: string;
  lastAttemptAt: string | null;
  nextAttemptAt: string;
}

interface EndpointDetailProps {
  slug: string;
  maxAttempts: number;
  endpoint: {
    id: string;
    url: string;
    description: string | null;
    events: WebhookEventType[];
    secret: string;
    apiVersion: string;
    disabledReason: "owner" | "failing" | null;
  };
  deliveries: Delivery[];
}

type Confirming = "rotate" | "delete" | null;

function subscribe() {
  return () => {};
}

function useTimeZone() {
  return useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "UTC",
  );
}

function formatTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));
}

const statusLabels = {
  pending: "Retrying",
  succeeded: "Delivered",
  failed: "Failed",
} as const;

export function EndpointDetail({
  slug,
  maxAttempts,
  endpoint,
  deliveries,
}: EndpointDetailProps) {
  const timeZone = useTimeZone();
  const [isEditing, setIsEditing] = useState(false);
  const [isSecretShown, setIsSecretShown] = useState(false);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [result, setResult] = useState<WebhookActionResult>({});
  const [isPending, startTransition] = useTransition();
  const [isSendingTest, setIsSendingTest] = useState(false);
  const isEnabled = endpoint.disabledReason === null;

  function askToConfirm(kind: NonNullable<Confirming>) {
    setConfirming(kind);
    setIsConfirmOpen(true);
  }

  function run(action: () => Promise<WebhookActionResult | undefined>) {
    startTransition(async () => {
      setResult((await action()) ?? {});
    });
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link
          href={`/dashboard/${slug}/settings/developers/webhooks`}
          className="inline-flex items-center gap-0.5 self-start rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ChevronLeftIcon
            aria-hidden="true"
            className="size-4 rtl:rotate-180"
          />
          Webhooks
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2
              dir="ltr"
              className="self-start font-mono text-lg leading-7 font-semibold tracking-tight break-all text-foreground"
            >
              {endpoint.url}
            </h2>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm leading-4.5 text-muted-foreground">
              <EndpointStatus disabledReason={endpoint.disabledReason} />
              {endpoint.description ? (
                <span>{endpoint.description}</span>
              ) : null}
              <span>API version {endpoint.apiVersion}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => {
                setIsSendingTest(true);
                run(async () => {
                  const next = await sendTestEventAction(slug, endpoint.id);
                  setIsSendingTest(false);
                  return next;
                });
              }}
            >
              <SendIcon aria-hidden="true" />
              {isSendingTest ? "Sending…" : "Send test event"}
            </Button>
            <Menu>
              <MenuTrigger
                aria-label="More actions"
                render={
                  <Button type="button" variant="outline" size="icon-sm" />
                }
              >
                <EllipsisIcon aria-hidden="true" />
              </MenuTrigger>
              <MenuContent align="end" className="min-w-40">
                <MenuItem onSelect={() => setIsEditing(true)}>Edit</MenuItem>
                <MenuItem
                  onSelect={() =>
                    run(() =>
                      setEndpointEnabledAction(slug, endpoint.id, !isEnabled),
                    )
                  }
                >
                  {isEnabled ? "Turn off" : "Turn on"}
                </MenuItem>
                <MenuSeparator />
                <MenuItem
                  className="text-destructive"
                  onSelect={() => askToConfirm("delete")}
                >
                  Delete
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </div>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={cn(
          "-my-3 text-sm empty:hidden md:-my-5",
          result.error ? "text-destructive" : "text-success",
        )}
      >
        {result.error ?? result.message ?? ""}
      </p>

      {endpoint.disabledReason === "failing" ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3">
          <TriangleAlertIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-destructive"
          />
          <p className="min-w-0 flex-1 text-sm leading-5 text-foreground">
            Turned off after 5 events in a row failed every attempt. Fix the
            receiver, send a test event, then turn the endpoint back on.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() =>
              run(() => setEndpointEnabledAction(slug, endpoint.id, true))
            }
          >
            Turn on
          </Button>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <section
          aria-labelledby="webhook-secret-heading"
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <div className="border-b border-border px-5 py-4">
            <h3
              id="webhook-secret-heading"
              className="text-sm leading-4.5 font-medium text-foreground"
            >
              Signing secret
            </h3>
            <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
              Check each request&apos;s webhook-signature header with it. Any
              Standard Webhooks library does this for you.
            </p>
          </div>
          <div className="flex flex-col gap-3 p-5">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-muted px-3 py-1.5">
              <code
                dir="ltr"
                className="min-w-0 flex-1 font-mono text-xs break-all text-foreground"
              >
                {isSecretShown ? endpoint.secret : `whsec_${"•".repeat(24)}`}
              </code>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="shrink-0 text-muted-foreground"
                aria-label={isSecretShown ? "Hide secret" : "Show secret"}
                aria-pressed={isSecretShown}
                onClick={() => setIsSecretShown((shown) => !shown)}
              >
                {isSecretShown ? (
                  <EyeOffIcon aria-hidden="true" />
                ) : (
                  <EyeIcon aria-hidden="true" />
                )}
              </Button>
              <CopyButton value={endpoint.secret} label="signing secret" />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => askToConfirm("rotate")}
            >
              Rotate secret
            </Button>
          </div>
        </section>

        <section
          aria-labelledby="webhook-events-heading"
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <div className="border-b border-border px-5 py-4">
            <h3
              id="webhook-events-heading"
              className="text-sm leading-4.5 font-medium text-foreground"
            >
              Events
            </h3>
            <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
              Failed deliveries are retried up to {maxAttempts - 1} more times,
              waiting longer each time.
            </p>
          </div>
          <ul className="flex flex-wrap gap-1.5 p-5">
            {endpoint.events.map((event) => (
              <li
                key={event}
                dir="ltr"
                className="rounded-md bg-muted px-2 py-1 font-mono text-xs leading-4 text-foreground"
              >
                {event}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="webhook-deliveries-heading">
        <h3
          id="webhook-deliveries-heading"
          className="mb-3 text-sm leading-4.5 font-medium text-foreground"
        >
          Deliveries
        </h3>
        {deliveries.length === 0 ? (
          <p className="rounded-xl border border-dashed px-5 py-8 text-center text-sm text-muted-foreground">
            Nothing sent yet. Send a test event to check the receiver.
          </p>
        ) : (
          <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
            {deliveries.map((delivery) => (
              <li key={delivery.id}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:-outline-offset-2 focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 rtl:rotate-180 rtl:group-open:rotate-90"
                    />
                    <span
                      dir="ltr"
                      className="min-w-0 flex-1 truncate text-start font-mono text-[0.8125rem] leading-5 text-foreground"
                    >
                      {delivery.eventType}
                    </span>
                    <span className="inline-flex w-24 items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 rounded-full",
                          delivery.status === "succeeded"
                            ? "bg-success"
                            : delivery.status === "failed"
                              ? "bg-destructive"
                              : "bg-warning",
                        )}
                      />
                      {statusLabels[delivery.status]}
                    </span>
                    <span className="w-12 font-mono text-xs text-muted-foreground tabular-nums">
                      {delivery.lastStatusCode ?? "—"}
                    </span>
                    <span className="w-40 text-end text-xs leading-4 text-muted-foreground tabular-nums">
                      {formatTime(delivery.createdAt, timeZone)}
                    </span>
                  </summary>
                  <div className="flex flex-col gap-4 border-t border-border bg-muted/30 px-4 py-4">
                    <dl className="grid grid-cols-2 gap-3 text-xs leading-4 sm:grid-cols-4">
                      <div className="flex flex-col gap-1">
                        <dt className="text-muted-foreground">Attempts</dt>
                        <dd className="text-foreground tabular-nums">
                          {delivery.attempts} of {delivery.maxAttempts}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="text-muted-foreground">Last attempt</dt>
                        <dd className="text-foreground tabular-nums">
                          {delivery.lastAttemptAt
                            ? formatTime(delivery.lastAttemptAt, timeZone)
                            : "Not yet"}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="text-muted-foreground">
                          {delivery.status === "pending"
                            ? "Next attempt"
                            : "Took"}
                        </dt>
                        <dd className="text-foreground tabular-nums">
                          {delivery.status === "pending"
                            ? formatTime(delivery.nextAttemptAt, timeZone)
                            : delivery.lastDurationMs !== null
                              ? `${delivery.lastDurationMs} ms`
                              : "—"}
                        </dd>
                      </div>
                      <div className="flex items-start sm:justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            run(() =>
                              resendDeliveryAction(
                                slug,
                                endpoint.id,
                                delivery.id,
                              ),
                            )
                          }
                        >
                          {delivery.status === "pending"
                            ? "Retry now"
                            : "Resend"}
                        </Button>
                      </div>
                    </dl>
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <h4 className="text-xs leading-4 text-muted-foreground">
                          Request body
                        </h4>
                        <pre
                          dir="ltr"
                          className="max-h-72 overflow-auto rounded-lg border border-border bg-card p-3 font-mono text-xs leading-4.5 text-foreground"
                        >
                          {delivery.payload}
                        </pre>
                      </div>
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <h4 className="text-xs leading-4 text-muted-foreground">
                          Response
                        </h4>
                        <pre
                          dir="ltr"
                          className="max-h-72 overflow-auto rounded-lg border border-border bg-card p-3 font-mono text-xs leading-4.5 whitespace-pre-wrap text-foreground"
                        >
                          {delivery.lastError ??
                            (delivery.lastResponseBody || "(empty)")}
                        </pre>
                      </div>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        <DialogBackdrop />
        <DialogContent className={dialogClassName}>
          {isEditing ? (
            <EndpointForm
              slug={slug}
              endpoint={endpoint}
              onSaved={() => {
                setIsEditing(false);
                setResult({ message: "Endpoint saved." });
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={isConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !isPending) setIsConfirmOpen(false);
        }}
        dismissible={!isPending}
      >
        <AlertDialogBackdrop />
        <AlertDialogContent>
          <div className="flex flex-col gap-1.5">
            <AlertDialogTitle>
              {confirming === "delete"
                ? "Delete this endpoint?"
                : "Rotate the signing secret?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirming === "delete"
                ? "Events stop going to this URL, and its delivery log is deleted."
                : "Requests are signed with a new secret from now on. Update the receiver at once, or it will refuse them."}
            </AlertDialogDescription>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AlertDialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                />
              }
            >
              Cancel
            </AlertDialogClose>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isPending}
              onClick={() =>
                startTransition(async () => {
                  const next =
                    confirming === "delete"
                      ? await deleteEndpointAction(slug, endpoint.id)
                      : await rotateSecretAction(slug, endpoint.id);
                  setResult(
                    next.error ? next : { message: "Signing secret rotated." },
                  );
                  setIsConfirmOpen(false);
                })
              }
            >
              {confirming === "delete" ? "Delete endpoint" : "Rotate secret"}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
