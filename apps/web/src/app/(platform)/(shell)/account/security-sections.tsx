"use client";

import {
  useClerk,
  useReverification,
  useSession,
  type useUser,
} from "@clerk/nextjs";
import { isReverificationCancelledError } from "@clerk/nextjs/errors";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@skateshop/ui/components/alert-dialog";
import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import { Checkbox } from "@skateshop/ui/components/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@skateshop/ui/components/field";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@skateshop/ui/components/password-input";
import { LaptopIcon, SmartphoneIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { checkForm, FormAlert, readField } from "@/components/auth/auth-fields";
import {
  useAuthErrorMessage,
  useAuthMessages,
} from "@/components/auth/auth-messages";
import {
  formatSessionDevice,
  formatSessionLocation,
  sortActiveSessions,
} from "@/lib/account-profile";
import { type AuthError, getAuthError } from "@/lib/auth-errors";

import { deleteAccountAction } from "./actions";

export type ClerkUser = NonNullable<ReturnType<typeof useUser>["user"]>;
type SessionWithActivities = Awaited<
  ReturnType<ClerkUser["getSessions"]>
>[number];
type ReverificationOptions = NonNullable<
  Parameters<typeof useReverification>[1]
>;
export type NeedsReverificationHandler = NonNullable<
  ReverificationOptions["onNeedsReverification"]
>;
type PasswordReverificationResult = Parameters<
  Parameters<NeedsReverificationHandler>[0]["complete"]
>[0];

const initialSessionLimit = 5;

const sessionDateFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function describedBy(...ids: (string | false | null | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

export function PasswordSection({
  user,
  onNeedsReverification,
}: {
  user: ClerkUser;
  onNeedsReverification: NeedsReverificationHandler;
}) {
  const t = useAuthMessages();
  const errorMessage = useAuthErrorMessage();
  const [formKey, setFormKey] = useState(0);
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [error, setError] = useState<AuthError | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const hasPassword = user.passwordEnabled;

  const submitPasswordUpdate = useReverification(
    (
      reverification: PasswordReverificationResult | undefined,
      params: {
        currentPassword?: string;
        newPassword: string;
        signOutOfOtherSessions: boolean;
      },
    ) =>
      reverification?.passwordReset
        ? user.reload()
        : user.updatePassword(params),
    { onNeedsReverification, passReverificationResult: true },
  );

  const currentPasswordError =
    error?.field === "currentPassword" ? error : null;
  const newPasswordError =
    error?.field === "newPassword" || error?.field === "password"
      ? error
      : null;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    const form = event.currentTarget;
    const invalid = checkForm(form);
    if (invalid) {
      setError(invalid);
      setStatus(null);
      return;
    }
    const currentPassword = hasPassword
      ? readField(form, "currentPassword")
      : undefined;
    const newPassword = readField(form, "newPassword");

    setError(null);
    setStatus(null);
    setIsPending(true);
    try {
      await submitPasswordUpdate({
        ...(currentPassword !== undefined ? { currentPassword } : {}),
        newPassword,
        signOutOfOtherSessions: signOutOthers,
      });
      setFormKey((value) => value + 1);
      setStatus(hasPassword ? "Password updated." : "Password set.");
    } catch (error) {
      if (!isReverificationCancelledError(error)) {
        setError(getAuthError(error));
      }
    } finally {
      setIsPending(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Password
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          {hasPassword
            ? "Update the password you use to sign in."
            : "Set a password so you can sign in with email and password."}
        </p>
      </div>

      <form
        key={formKey}
        noValidate
        onSubmit={onSubmit}
        className="flex flex-col gap-4 p-5"
      >
        <FormAlert error={error} />

        {hasPassword ? (
          <Field data-invalid={currentPasswordError ? true : undefined}>
            <FieldLabel htmlFor="account-current-password">
              Current password
            </FieldLabel>
            <PasswordInput
              name="currentPassword"
              autoComplete="current-password"
              required
              className="h-9 max-w-sm"
            >
              <PasswordInputControl
                id="account-current-password"
                aria-invalid={currentPasswordError ? true : undefined}
                aria-describedby={describedBy(
                  currentPasswordError && "account-current-password-error",
                )}
              />
              <PasswordInputToggle aria-label={t("showPassword")} />
            </PasswordInput>
            {currentPasswordError ? (
              <FieldError id="account-current-password-error">
                {errorMessage(currentPasswordError)}
              </FieldError>
            ) : null}
          </Field>
        ) : null}

        <Field data-invalid={newPasswordError ? true : undefined}>
          <FieldLabel htmlFor="account-new-password">New password</FieldLabel>
          <PasswordInput
            name="newPassword"
            autoComplete="new-password"
            required
            className="h-9 max-w-sm"
          >
            <PasswordInputControl
              id="account-new-password"
              aria-invalid={newPasswordError ? true : undefined}
              aria-describedby={describedBy(
                "account-new-password-hint",
                newPasswordError && "account-new-password-error",
              )}
            />
            <PasswordInputToggle aria-label={t("showPassword")} />
          </PasswordInput>
          <FieldDescription id="account-new-password-hint">
            {t("newPasswordHint")}
          </FieldDescription>
          {newPasswordError ? (
            <FieldError id="account-new-password-error">
              {errorMessage(newPasswordError)}
            </FieldError>
          ) : null}
        </Field>

        <Field orientation="horizontal" className="items-center gap-2.5">
          <Checkbox
            id="account-sign-out-others"
            checked={signOutOthers}
            onCheckedChange={(checked) => setSignOutOthers(checked === true)}
          />
          <FieldLabel
            htmlFor="account-sign-out-others"
            className="cursor-pointer font-normal text-muted-foreground"
          >
            Sign out of other devices
          </FieldLabel>
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p
            role="status"
            aria-live="polite"
            className="text-[0.8125rem] leading-4.5 text-muted-foreground"
          >
            {status ?? ""}
          </p>
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending
              ? "Saving…"
              : hasPassword
                ? "Update password"
                : "Set password"}
          </Button>
        </div>
      </form>
    </section>
  );
}

export function SessionsSection({ user }: { user: ClerkUser }) {
  const { session: currentSession } = useSession();
  const [sessions, setSessions] = useState<SessionWithActivities[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const list = await user.getSessions();
        if (!ignore) {
          setSessions(list);
          setLoadError(null);
        }
      } catch {
        if (!ignore) {
          setLoadError("We couldn't load your active sessions.");
        }
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }
    void load();
    return () => {
      ignore = true;
    };
  }, [user]);

  const activeSessions = sortActiveSessions(sessions, currentSession?.id);
  const visibleSessions = isExpanded
    ? activeSessions
    : activeSessions.slice(0, initialSessionLimit);
  const hiddenCount = activeSessions.length - visibleSessions.length;

  async function onRevoke(session: SessionWithActivities) {
    if (revokingId) return;
    setRevokingId(session.id);
    setLoadError(null);
    try {
      await session.revoke();
      setSessions((list) => list.filter((entry) => entry.id !== session.id));
    } catch {
      setLoadError("We couldn't sign out that device. Try again.");
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Active sessions
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Devices currently signed in to your account.
        </p>
      </div>

      <div className="flex flex-col">
        {loadError ? (
          <div className="p-5">
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive dark:bg-destructive/20"
            >
              {loadError}
            </p>
          </div>
        ) : null}

        {isLoading ? (
          <ul aria-hidden="true" className="divide-y divide-border">
            {Array.from({ length: 2 }).map((_, index) => (
              <li
                key={index}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 size-8 shrink-0 rounded-lg bg-muted motion-safe:animate-pulse" />
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="h-4 w-36 rounded-sm bg-muted motion-safe:animate-pulse" />
                    <span className="h-3.5 w-44 rounded-sm bg-muted motion-safe:animate-pulse" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : visibleSessions.length === 0 ? (
          <p className="p-5 text-[0.8125rem] text-muted-foreground">
            No active sessions found.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visibleSessions.map((entry) => {
              const isCurrent = entry.id === currentSession?.id;
              const device = formatSessionDevice(entry.latestActivity);
              const location = formatSessionLocation(entry.latestActivity);
              const lastActive = sessionDateFormat.format(
                new Date(entry.lastActiveAt),
              );
              const isRevoking = revokingId === entry.id;
              const DeviceIcon = entry.latestActivity?.isMobile
                ? SmartphoneIcon
                : LaptopIcon;

              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                    >
                      <DeviceIcon className="size-4" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[0.8125rem] leading-4.5 font-medium text-foreground">
                          {device}
                        </span>
                        {isCurrent ? (
                          <Badge variant="secondary">This device</Badge>
                        ) : null}
                      </div>
                      <span className="text-xs leading-4 text-muted-foreground">
                        {location ? (
                          <>
                            <span dir="ltr">{location}</span>
                            {" · "}
                          </>
                        ) : null}
                        Last active {lastActive}
                      </span>
                    </div>
                  </div>
                  {!isCurrent ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isRevoking}
                      onClick={() => {
                        void onRevoke(entry);
                      }}
                    >
                      {isRevoking ? "Signing out…" : "Sign out"}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {hiddenCount > 0 ? (
          <div className="border-t border-border px-5 py-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(true)}
            >
              Show all {activeSessions.length} sessions
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function DeleteAccountSection({
  activeStoreCount,
  onNeedsReverification,
}: {
  activeStoreCount: number;
  onNeedsReverification: NeedsReverificationHandler;
}) {
  const clerk = useClerk();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasActiveStores = activeStoreCount > 0;

  const runDeleteAccount = useReverification(deleteAccountAction, {
    onNeedsReverification,
  });

  async function onConfirmDelete() {
    if (isDeleting || hasActiveStores) return;
    setError(null);
    setIsDeleting(true);
    try {
      const result = await runDeleteAccount();
      if (!result || !("ok" in result) || !result.ok) {
        setError(
          result && "error" in result && typeof result.error === "string"
            ? result.error
            : "We couldn't delete your account. Try again.",
        );
        return;
      }
      setIsOpen(false);
      try {
        await clerk.signOut({ redirectUrl: "/" });
      } catch {
        window.location.assign("/");
      }
    } catch (error) {
      if (!isReverificationCancelledError(error)) {
        setError("We couldn't delete your account. Try again.");
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Delete account
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Permanently remove your skateshop account and personal details.
        </p>
      </div>

      <div className="flex flex-col items-start gap-3 p-5">
        {hasActiveStores ? (
          <>
            <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
              You still have {activeStoreCount} active{" "}
              {activeStoreCount === 1 ? "store" : "stores"}. Archive{" "}
              {activeStoreCount === 1 ? "it" : "them"} from store settings first
              so shoppers can&apos;t place orders nobody can fulfill.
            </p>
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/dashboard" />}
            >
              Go to your stores
            </Button>
          </>
        ) : (
          <>
            <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
              Your sign-in credentials, name, email and profile photo will be
              cleared. Archived stores and past order records stay intact
              without your personal details.
            </p>
            <AlertDialog
              open={isOpen}
              onOpenChange={(open) => {
                if (!isDeleting) {
                  setIsOpen(open);
                  if (!open) setError(null);
                }
              }}
              dismissible={!isDeleting}
            >
              <AlertDialogTrigger
                render={
                  <Button type="button" variant="destructive" size="sm" />
                }
              >
                Delete account
              </AlertDialogTrigger>
              <AlertDialogBackdrop />
              <AlertDialogContent>
                <div className="flex flex-col gap-1.5">
                  <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently deletes your account and clears your
                    personal details. You&apos;ll be signed out immediately and
                    can&apos;t undo this.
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
                        disabled={isDeleting}
                      />
                    }
                  >
                    Cancel
                  </AlertDialogClose>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={isDeleting}
                    onClick={() => {
                      void onConfirmDelete();
                    }}
                  >
                    {isDeleting ? "Deleting…" : "Delete account"}
                  </Button>
                </div>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </div>
    </section>
  );
}
