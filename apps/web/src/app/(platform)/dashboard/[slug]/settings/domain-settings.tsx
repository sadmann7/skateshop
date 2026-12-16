"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@skateshop/ui/components/alert-dialog";
import { Button } from "@skateshop/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { cn } from "@skateshop/ui/lib/utils";
import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  RotateCwIcon,
} from "lucide-react";
import {
  useActionState,
  useEffect,
  useEffectEvent,
  useState,
  useTransition,
} from "react";

import type { StoreDomainStatus } from "@/lib/store-domain";

import {
  addDomainAction,
  checkDomainAction,
  type DomainFormState,
  removeDomainAction,
} from "./domain-actions";

type DomainStatus = Extract<StoreDomainStatus, { kind: "domain" }>;

const pollIntervalMs = 20_000;

const stateLabels: Record<DomainStatus["state"], string> = {
  active: "Active",
  pending: "Waiting for DNS",
  ownership: "Verify ownership",
  failed: "Failed",
  unknown: "Couldn't check",
};

interface DomainSettingsProps {
  storeSlug: string;
  initialStatus: StoreDomainStatus;
  canUseApex: boolean;
}

export function DomainSettings({
  storeSlug,
  initialStatus,
  canUseApex,
}: DomainSettingsProps) {
  const [status, setStatus] = useState(initialStatus);
  const [hasChanged, setHasChanged] = useState(false);

  function onStatusChange(next: StoreDomainStatus) {
    if (next.kind !== status.kind) setHasChanged(true);
    setStatus(next);
  }

  return (
    <section
      aria-labelledby="domain-title"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="border-b border-border px-5 py-4">
        <h2
          id="domain-title"
          className="text-sm leading-4.5 font-medium text-foreground"
        >
          Custom domain
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Serve the store on a domain you own. HTTPS is set up for you.
        </p>
      </div>

      <span role="status" className="sr-only">
        {status.kind === "domain"
          ? `${status.hostname}: ${stateLabels[status.state]}`
          : status.kind === "none" && hasChanged
            ? "Custom domain removed"
            : ""}
      </span>
      {status.kind === "unavailable" ? (
        <p className="p-5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Custom domains aren't set up on this deployment yet.
        </p>
      ) : status.kind === "none" ? (
        <>
          <AddDomainForm
            storeSlug={storeSlug}
            canUseApex={canUseApex}
            hasFocus={hasChanged}
            onStatusChange={onStatusChange}
          />
          <DomainNextSteps canUseApex={canUseApex} />
        </>
      ) : (
        <DomainDetails
          storeSlug={storeSlug}
          status={status}
          hasFocus={hasChanged}
          onStatusChange={onStatusChange}
        />
      )}
    </section>
  );
}

interface AddDomainFormProps {
  storeSlug: string;
  canUseApex: boolean;
  hasFocus: boolean;
  onStatusChange: (status: StoreDomainStatus) => void;
}

function AddDomainForm({
  storeSlug,
  canUseApex,
  hasFocus,
  onStatusChange,
}: AddDomainFormProps) {
  const [state, formAction, isPending] = useActionState(
    async (previous: DomainFormState, formData: FormData) => {
      const result = await addDomainAction(storeSlug, previous, formData);
      if (result.status) onStatusChange(result.status);
      const hostname = formData.get("hostname");
      return {
        ...result,
        hostname: typeof hostname === "string" ? hostname : "",
      };
    },
    { hostname: "" },
  );

  useEffect(() => {
    if (state.error) document.getElementById("domain-hostname")?.focus();
  }, [state]);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-3 p-5">
      <Field data-invalid={state.error ? true : undefined}>
        <FieldLabel htmlFor="domain-hostname">Domain</FieldLabel>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="domain-hostname"
            name="hostname"
            defaultValue={state.hostname}
            required
            autoFocus={hasFocus}
            dir="ltr"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="shop.kickflipsupply.com"
            className="font-mono text-[0.8125rem] sm:max-w-xs"
            aria-invalid={state.error ? true : undefined}
            aria-describedby={
              state.error
                ? "domain-hostname-help domain-hostname-error"
                : "domain-hostname-help"
            }
          />
          <Button type="submit" disabled={isPending} className="h-9">
            {isPending ? "Adding…" : "Add domain"}
          </Button>
        </div>
        <FieldDescription id="domain-hostname-help">
          {canUseApex
            ? "A subdomain such as shop.kickflipsupply.com is quickest to set up. An apex domain such as kickflipsupply.com works too."
            : "Use a subdomain such as shop.kickflipsupply.com. Apex domains such as kickflipsupply.com aren't supported."}
        </FieldDescription>
        <FieldError id="domain-hostname-error">{state.error}</FieldError>
      </Field>
    </form>
  );
}

function DomainNextSteps({ canUseApex }: { canUseApex: boolean }) {
  const steps = canUseApex
    ? [
        {
          title: "Add a routing record",
          description:
            "A CNAME for a subdomain, or A records for an apex domain, where your domain's DNS is managed.",
        },
        {
          title: "Prove it's yours, if asked",
          description:
            "A TXT record, only when the domain service asks for one.",
        },
      ]
    : [
        {
          title: "Add a routing record",
          description: "A CNAME record, where your domain's DNS is managed.",
        },
        {
          title: "Prove it's yours",
          description:
            "Two TXT records: one shows the domain is yours, the other lets its HTTPS certificate be issued.",
        },
      ];
  steps.push({
    title: "Watch each record go live",
    description:
      "Each record's status moves from Not found yet to Found on its own, and HTTPS turns on once they're all found. Most changes take minutes, some up to a day.",
  });
  return (
    <div className="border-t border-border px-5 py-4">
      <h3 className="text-xs leading-4 font-medium text-muted-foreground">
        What happens next
      </h3>
      <ol className="mt-3 flex flex-col gap-3">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[0.6875rem] leading-none font-medium text-muted-foreground tabular-nums"
            >
              {index + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-[0.8125rem] leading-5 text-foreground">
                {step.title}
              </p>
              <p className="text-[0.8125rem] leading-5 text-muted-foreground">
                {step.description}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface DomainDetailsProps {
  storeSlug: string;
  status: DomainStatus;
  hasFocus: boolean;
  onStatusChange: (status: StoreDomainStatus) => void;
}

function DomainDetails({
  storeSlug,
  status,
  hasFocus,
  onStatusChange,
}: DomainDetailsProps) {
  const [isChecking, startCheck] = useTransition();
  const [removeState, removeAction, isRemoving] = useActionState(
    async (previous: DomainFormState) => {
      const result = await removeDomainAction(storeSlug, previous);
      if (result.status) onStatusChange(result.status);
      return result;
    },
    {},
  );
  const isActive = status.state === "active";

  function check(isVerifyRequested: boolean) {
    startCheck(async () => {
      try {
        onStatusChange(await checkDomainAction(storeSlug, isVerifyRequested));
      } catch {
        onStatusChange({ ...status, state: "unknown", checkedAt: Date.now() });
      }
    });
  }

  const needsCheck = !isActive || !status.isRecordedVerified;
  const checkEvent = useEffectEvent(() => check(false));
  useEffect(() => {
    if (!needsCheck) return;
    if (isActive) {
      checkEvent();
      return;
    }
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") checkEvent();
    }, pollIntervalMs);
    return () => window.clearInterval(interval);
  }, [needsCheck, isActive]);

  const routing = status.records.filter(
    (record) => record.purpose === "routing",
  );
  const ownership = status.records.filter(
    (record) => record.purpose === "ownership",
  );
  const certificate = status.records.filter(
    (record) => record.purpose === "certificate",
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {isActive ? (
            <a
              href={status.url}
              target="_blank"
              rel="noreferrer"
              dir="ltr"
              title={status.hostname}
              className="inline-flex min-w-0 items-center gap-1 font-mono text-[0.8125rem] leading-4.5 text-foreground underline-offset-2 hover:underline"
            >
              <span className="truncate">{status.hostname}</span>
              <ArrowUpRightIcon
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground"
              />
            </a>
          ) : (
            <span
              dir="ltr"
              title={status.hostname}
              className="truncate font-mono text-[0.8125rem] leading-4.5 text-foreground"
            >
              {status.hostname}
            </span>
          )}
          <StatusPill state={status.state} />
        </div>
        <div className="flex items-center gap-1 max-sm:-ms-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            autoFocus={hasFocus}
            aria-disabled={isChecking || undefined}
            onClick={() => {
              if (!isChecking) check(true);
            }}
          >
            <RotateCwIcon
              aria-hidden="true"
              className={cn(
                isChecking && "animate-spin motion-reduce:animate-none",
              )}
            />
            Check now
          </Button>
          <AlertDialog dismissible={!isRemoving}>
            <AlertDialogTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                />
              }
            >
              Remove
            </AlertDialogTrigger>
            <AlertDialogBackdrop />
            <AlertDialogContent>
              <div className="flex flex-col gap-1.5">
                <AlertDialogTitle>Remove {status.hostname}?</AlertDialogTitle>
                <AlertDialogDescription>
                  The store stops answering on this domain within a minute. Your
                  skateshop address keeps working.
                </AlertDialogDescription>
              </div>
              {removeState.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {removeState.error}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <AlertDialogClose
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isRemoving}
                    />
                  }
                >
                  Cancel
                </AlertDialogClose>
                <form action={removeAction}>
                  <Button
                    type="submit"
                    variant="destructive"
                    size="sm"
                    disabled={isRemoving}
                  >
                    {isRemoving ? "Removing…" : "Remove domain"}
                  </Button>
                </form>
              </div>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="flex flex-col gap-4 p-5">
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">
          {isActive
            ? "The store is live on this domain. Its links and search results point here from now on."
            : status.state === "ownership"
              ? "Add these records where your domain's DNS is managed to prove it's yours, then check again."
              : "Add this record where your domain's DNS is managed. Most changes show up within minutes, some take up to a day."}
        </p>

        {status.isCloudflare && !isActive ? (
          <div className="flex items-start gap-2.5 rounded-[10px] bg-warning/14 px-3 py-2.5 text-[0.8125rem] leading-5 text-foreground">
            <span
              aria-hidden="true"
              className="mt-2 size-1.5 shrink-0 rounded-full bg-warning"
            />
            <p>
              This domain's DNS is on Cloudflare. Set the record's proxy status
              to <strong className="font-medium">DNS only</strong> (grey cloud).
              With the proxy on, the certificate can't be issued and
              Cloudflare's Flexible SSL loops redirects.
            </p>
          </div>
        ) : null}

        {routing.length > 0 ? (
          <RecordList records={routing} />
        ) : status.state === "unknown" ? (
          <p className="text-[0.8125rem] leading-5 text-destructive">
            Couldn't reach the domain service. The records show again on the
            next check.
          </p>
        ) : null}
        {ownership.length > 0 ? (
          <RecordList records={ownership} label="Ownership" />
        ) : null}
        {certificate.length > 0 ? (
          <RecordList records={certificate} label="Certificate" />
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-5 py-3">
        <p className="text-xs leading-4 text-muted-foreground">
          {isActive
            ? "Verified. "
            : "Checking every 20 seconds while this page is open. "}
          Last checked at <CheckedAt checkedAt={status.checkedAt} />.
        </p>
      </div>
    </>
  );
}

function CheckedAt({ checkedAt }: { checkedAt: number }) {
  return (
    <time dateTime={new Date(checkedAt).toISOString()} suppressHydrationWarning>
      {new Date(checkedAt).toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      })}
    </time>
  );
}

function StatusPill({ state }: { state: DomainStatus["state"] }) {
  const tone =
    state === "active"
      ? "success"
      : state === "pending" || state === "ownership"
        ? "warning"
        : "destructive";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs leading-4 font-medium",
        tone === "success" && "bg-success/10 text-success",
        tone === "warning" && "bg-warning/12 text-warning",
        tone === "destructive" && "bg-destructive/10 text-destructive",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          tone === "success" && "bg-success",
          tone === "warning" && "bg-warning",
          tone === "destructive" && "bg-destructive",
        )}
      />
      {stateLabels[state]}
    </span>
  );
}

interface RecordListProps {
  records: DomainStatus["records"];
  label?: string;
}

function RecordList({ records, label }: RecordListProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div
        aria-hidden="true"
        className="hidden grid-cols-[4.5rem_minmax(0,8rem)_minmax(0,1fr)_6.5rem] gap-x-4 border-b border-border bg-muted/50 px-3.5 py-2 text-xs leading-4 font-medium text-muted-foreground sm:grid"
      >
        <span>Type</span>
        <span>Name</span>
        <span>Value</span>
        <span>{label ?? "Status"}</span>
      </div>
      <ul className="divide-y divide-border">
        {records.map((record) => (
          <li key={`${record.type}:${record.name}:${record.value}`}>
            <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 px-3.5 py-3 sm:grid-cols-[4.5rem_minmax(0,8rem)_minmax(0,1fr)_6.5rem] sm:items-center sm:py-2.5">
              <div className="contents sm:block">
                <dt className="text-xs leading-6 text-muted-foreground sm:sr-only">
                  Type
                </dt>
                <dd className="font-mono text-[0.8125rem] leading-6 text-foreground">
                  {record.type}
                </dd>
              </div>
              <div className="contents sm:block">
                <dt className="text-xs leading-6 text-muted-foreground sm:sr-only">
                  Name
                </dt>
                <dd className="flex min-w-0 items-center gap-1">
                  <span
                    dir="ltr"
                    className="truncate font-mono text-[0.8125rem] leading-6 text-foreground"
                    title={record.name}
                  >
                    {record.name}
                  </span>
                  <CopyButton value={record.name} label="name" />
                </dd>
              </div>
              <div className="contents sm:block">
                <dt className="text-xs leading-6 text-muted-foreground sm:sr-only">
                  Value
                </dt>
                <dd className="flex min-w-0 items-center gap-1">
                  <span
                    dir="ltr"
                    className="truncate font-mono text-[0.8125rem] leading-6 text-foreground"
                    title={record.value}
                  >
                    {record.value}
                  </span>
                  <CopyButton value={record.value} label="value" />
                </dd>
              </div>
              <div className="contents sm:block">
                <dt className="text-xs leading-6 text-muted-foreground sm:sr-only">
                  Status
                </dt>
                <dd
                  className={cn(
                    "inline-flex items-center gap-1.5 text-xs leading-6",
                    record.isValid ? "text-success" : "text-muted-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 rounded-full",
                      record.isValid ? "bg-success" : "bg-muted-foreground/50",
                    )}
                  />
                  {record.isValid ? "Found" : "Not found yet"}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [hasCopied, setHasCopied] = useState(false);

  useEffect(() => {
    if (!hasCopied) return;
    const timeout = window.setTimeout(() => setHasCopied(false), 1500);
    return () => window.clearTimeout(timeout);
  }, [hasCopied]);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={hasCopied ? `Copied ${label}` : `Copy ${label}`}
      className="shrink-0 text-muted-foreground"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setHasCopied(true);
        } catch {}
      }}
    >
      {hasCopied ? (
        <CheckIcon aria-hidden="true" className="text-success" />
      ) : (
        <CopyIcon aria-hidden="true" />
      )}
    </Button>
  );
}
