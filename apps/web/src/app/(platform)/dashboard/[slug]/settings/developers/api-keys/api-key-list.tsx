"use client";

import type { ApiKeyScope } from "@skateshop/db/schema";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@skateshop/ui/components/alert-dialog";
import { Button } from "@skateshop/ui/components/button";
import { Checkbox } from "@skateshop/ui/components/checkbox";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { Field, FieldError, FieldLabel } from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { cn } from "@skateshop/ui/lib/utils";
import { KeyRoundIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useId,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { CopyButton } from "../../copy-button";
import {
  createApiKeyAction,
  type CreateApiKeyState,
  revokeApiKeyAction,
} from "./actions";

const dialogClassName =
  "fixed inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-popover p-6 text-foreground shadow-edge-popover transition-[opacity,scale] duration-150 data-ending-style:scale-96 data-starting-style:scale-96 motion-reduce:transition-none";

export interface ApiKeyListItem {
  id: string;
  name: string;
  hint: string;
  scopes: ApiKeyScope[];
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

const resources = [
  { id: "products", label: "Products", detail: "Products, variants and stock" },
  { id: "orders", label: "Orders", detail: "Orders, buyers and shipping" },
] as const;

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

function formatDay(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

function describeScopes(scopes: ApiKeyScope[]) {
  return resources
    .map((resource) => {
      const canRead = scopes.includes(`${resource.id}:read`);
      const canWrite = scopes.includes(`${resource.id}:write`);
      if (canRead && canWrite) return `${resource.label}: read and write`;
      if (canRead) return `${resource.label}: read`;
      if (canWrite) return `${resource.label}: write`;
      return null;
    })
    .filter(Boolean)
    .join(" · ");
}

export function NewApiKeyButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [hasNewKey, setHasNewKey] = useState(false);

  return (
    <Dialog
      open={isOpen}
      dismissible={!hasNewKey}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (open) return;
        setFormKey((key) => key + 1);
        setHasNewKey(false);
        // The list refreshes only once the key is put away, so the dialog showing it stays mounted.
        router.refresh();
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>
        <PlusIcon aria-hidden="true" />
        New key
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent className={dialogClassName}>
        <NewApiKeyForm
          key={formKey}
          slug={slug}
          onCreated={() => setHasNewKey(true)}
        />
      </DialogContent>
    </Dialog>
  );
}

function NewApiKeyForm({
  slug,
  onCreated,
}: {
  slug: string;
  onCreated: () => void;
}) {
  const id = useId();
  const [state, formAction, isPending] = useActionState<
    CreateApiKeyState,
    FormData
  >(async (previous, formData) => {
    const next = await createApiKeyAction(slug, previous, formData);
    if (next.created) onCreated();
    return next;
  }, {});
  const errors = state.errors ?? {};

  if (state.created) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1 text-start">
          <DialogTitle className="text-base leading-6 font-medium text-foreground">
            Copy your key
          </DialogTitle>
          <DialogDescription className="text-sm leading-5 text-muted-foreground">
            This is the only time this key is shown. Store it in the tool that
            uses it; if you lose it, revoke it and make a new one.
          </DialogDescription>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2">
          <code
            dir="ltr"
            className="min-w-0 flex-1 font-mono text-xs break-all text-foreground"
          >
            {state.created.key}
          </code>
          <CopyButton value={state.created.key} label="API key" />
        </div>
        <div className="flex justify-end">
          <DialogClose render={<Button type="button" size="sm" />}>
            Done
          </DialogClose>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (isPending) return;
        const formData = new FormData(event.currentTarget);
        // Calling the action outside the form's action prop keeps what the owner typed when it returns errors.
        startTransition(() => formAction(formData));
      }}
      className="flex flex-col gap-5"
      noValidate
    >
      <div className="flex flex-col gap-1 text-start">
        <DialogTitle className="text-base leading-6 font-medium text-foreground">
          New API key
        </DialogTitle>
        <DialogDescription className="text-sm leading-5 text-muted-foreground">
          Give a tool only the access it needs. You can revoke the key at any
          time.
        </DialogDescription>
      </div>

      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
        <Input
          id={`${id}-name`}
          name="name"
          maxLength={60}
          placeholder="Shipping labels"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${id}-name-error` : undefined}
        />
        <FieldError id={`${id}-name-error`}>{errors.name}</FieldError>
      </Field>

      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={errors.scopes ? `${id}-scopes-error` : undefined}
      >
        <legend className="mb-2 text-sm leading-4.5 font-medium text-foreground">
          Access
        </legend>
        <div className="overflow-hidden rounded-lg border border-border">
          {resources.map((resource) => (
            <div
              key={resource.id}
              className="flex items-center gap-4 border-b border-border px-3 py-2.5 last:border-b-0"
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm leading-5 text-foreground">
                  {resource.label}
                </span>
                <span className="text-xs leading-4 text-muted-foreground">
                  {resource.detail}
                </span>
              </div>
              {(["read", "write"] as const).map((access) => (
                <label
                  key={access}
                  className="flex cursor-pointer items-center gap-2 text-[0.8125rem] leading-5 text-foreground"
                >
                  <Checkbox
                    name="scopes"
                    value={`${resource.id}:${access}`}
                    defaultChecked={access === "read"}
                    aria-label={`${access === "read" ? "Read" : "Write"} ${resource.label.toLowerCase()}`}
                  />
                  <span aria-hidden="true">
                    {access === "read" ? "Read" : "Write"}
                  </span>
                </label>
              ))}
            </div>
          ))}
        </div>
        <FieldError id={`${id}-scopes-error`}>{errors.scopes}</FieldError>
      </fieldset>

      {errors.form ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <DialogClose
          render={<Button type="button" variant="outline" size="sm" />}
        >
          Cancel
        </DialogClose>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Creating…" : "Create key"}
        </Button>
      </div>
    </form>
  );
}

export function ApiKeyList({
  slug,
  keys,
}: {
  slug: string;
  keys: ApiKeyListItem[];
}) {
  const timeZone = useTimeZone();
  const [revoking, setRevoking] = useState<ApiKeyListItem | null>(null);

  if (keys.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <KeyRoundIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="flex max-w-sm flex-col gap-1">
          <h2 className="text-sm font-medium text-foreground">
            No API keys yet
          </h2>
          <p className="text-sm leading-5 text-muted-foreground">
            Make a key for each tool you connect, so you can cut one off without
            touching the others.
          </p>
        </div>
        <NewApiKeyButton slug={slug} />
      </div>
    );
  }

  return (
    <section aria-labelledby="api-keys-heading">
      <h3 id="api-keys-heading" className="sr-only">
        API keys
      </h3>
      <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
        {keys.map((key) => {
          const isRevoked = key.revokedAt !== null;
          return (
            <li
              key={key.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
            >
              <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      "truncate text-sm leading-5 font-medium",
                      isRevoked ? "text-muted-foreground" : "text-foreground",
                    )}
                  >
                    {key.name}
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono text-xs leading-4 text-muted-foreground"
                  >
                    {key.hint}…
                  </span>
                </span>
                <span className="text-xs leading-4 text-muted-foreground">
                  {describeScopes(key.scopes)}
                </span>
              </div>
              <span className="text-xs leading-4 text-muted-foreground">
                {isRevoked && key.revokedAt
                  ? `Revoked ${formatDay(key.revokedAt, timeZone)}`
                  : key.lastUsedAt
                    ? `Last used ${formatDay(key.lastUsedAt, timeZone)}`
                    : `Created ${formatDay(key.createdAt, timeZone)}, not used yet`}
              </span>
              {isRevoked ? (
                <span className="inline-flex w-17 items-center justify-end gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-muted-foreground"
                  />
                  Revoked
                </span>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-17"
                  aria-label={`Revoke ${key.name}`}
                  onClick={() => setRevoking(key)}
                >
                  Revoke
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <RevokeDialog
        slug={slug}
        apiKey={revoking}
        onClose={() => setRevoking(null)}
      />
    </section>
  );
}

function RevokeDialog({
  slug,
  apiKey,
  onClose,
}: {
  slug: string;
  apiKey: ApiKeyListItem | null;
  onClose: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <AlertDialog
      open={apiKey !== null}
      onOpenChange={(open) => {
        if (!open && !isPending) {
          setError(null);
          onClose();
        }
      }}
      dismissible={!isPending}
    >
      <AlertDialogBackdrop />
      <AlertDialogContent>
        <div className="flex flex-col gap-1.5">
          <AlertDialogTitle>Revoke {apiKey?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Tools using this key stop working at once. This can&apos;t be
            undone; make a new key to connect them again.
          </AlertDialogDescription>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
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
            onClick={() => {
              if (!apiKey) return;
              startTransition(async () => {
                const result = await revokeApiKeyAction(slug, apiKey.id);
                if (result.error) {
                  setError(result.error);
                  return;
                }
                setError(null);
                onClose();
              });
            }}
          >
            {isPending ? "Revoking…" : "Revoke key"}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
