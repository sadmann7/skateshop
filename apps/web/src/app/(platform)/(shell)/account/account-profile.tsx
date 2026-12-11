"use client";

import { useClerk, useReverification, useUser } from "@clerk/nextjs";
import { isReverificationCancelledError } from "@clerk/nextjs/errors";
import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import { Field, FieldError, FieldLabel } from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { PlusIcon, UploadIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AccountAvatar } from "@/components/account-avatar";
import {
  checkForm,
  CodeField,
  EmailField,
  FormAlert,
  readField,
  ResendButton,
} from "@/components/auth/auth-fields";
import { useAuthMessages } from "@/components/auth/auth-messages";
import { getAccountSummary } from "@/lib/account";
import {
  maxAccountNameLength,
  validateProfileImage,
} from "@/lib/account-profile";
import { type AuthError, getAuthError } from "@/lib/auth-errors";

import { updateAccountNameAction } from "./actions";
import {
  ReverificationDialog,
  type ReverificationRequest,
} from "./reverification-dialog";
import {
  type ClerkUser,
  DeleteAccountSection,
  type NeedsReverificationHandler,
  PasswordSection,
  SessionsSection,
} from "./security-sections";

type ClerkEmailAddress = ClerkUser["emailAddresses"][number];

export interface InitialAccountSnapshot {
  firstName: string;
  lastName: string;
  email: string;
  name: string;
  initials: string;
  imageUrl: string | null;
  createdAt: string | null;
  storeCount: number;
  maxStores: number;
}

const memberDateFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

export function AccountProfile({
  initial,
}: {
  initial: InitialAccountSnapshot;
}) {
  const { isLoaded, user } = useUser();
  const clerk = useClerk();
  const [reverification, setReverification] =
    useState<ReverificationRequest | null>(null);
  const requestIdRef = useRef(0);

  const onNeedsReverification: NeedsReverificationHandler = ({
    level,
    complete,
    cancel,
  }) => {
    requestIdRef.current += 1;
    setReverification({
      id: requestIdRef.current,
      level,
      complete,
      cancel,
    });
  };

  const summary =
    isLoaded && user
      ? getAccountSummary(user)
      : {
          name: initial.name,
          email: initial.email,
          initials: initial.initials,
          imageUrl: initial.imageUrl,
        };
  const memberSince = user?.createdAt
    ? memberDateFormat.format(new Date(user.createdAt))
    : initial.createdAt
      ? memberDateFormat.format(new Date(initial.createdAt))
      : null;

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0">
        <div className="flex min-w-0 flex-col gap-5 lg:pe-10">
          {isLoaded && user ? (
            <>
              <ProfileDetailsSection user={user} />
              <EmailsSection
                user={user}
                onNeedsReverification={onNeedsReverification}
              />
              <ConnectedAccountsSection
                user={user}
                onNeedsReverification={onNeedsReverification}
              />
              <PasswordSection
                user={user}
                onNeedsReverification={onNeedsReverification}
              />
              <SessionsSection user={user} />
              <DeleteAccountSection
                activeStoreCount={initial.storeCount}
                onNeedsReverification={onNeedsReverification}
              />
            </>
          ) : (
            <AccountSectionsSkeleton />
          )}
        </div>

        <aside
          aria-label="Account summary"
          className="border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
        >
          <dl className="flex flex-col gap-5 text-[0.8125rem] leading-4.5">
            {summary.email ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Signed in as
                </dt>
                <dd
                  dir="ltr"
                  className="font-mono text-xs leading-4 break-all text-foreground"
                >
                  {summary.email}
                </dd>
              </div>
            ) : null}
            {memberSince ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Member since
                </dt>
                <dd className="font-medium text-foreground">{memberSince}</dd>
              </div>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Stores
              </dt>
              <dd className="flex flex-col gap-1">
                <span className="font-medium text-foreground">
                  {initial.storeCount} of {initial.maxStores} stores
                </span>
                <Link
                  href="/dashboard"
                  className="self-start rounded-sm text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  Open your stores
                </Link>
              </dd>
            </div>
            <div className="border-t border-border pt-5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void clerk.signOut({ redirectUrl: "/" });
                }}
              >
                Sign out
              </Button>
            </div>
          </dl>
        </aside>
      </div>

      <ReverificationDialog
        request={reverification}
        onClose={() => setReverification(null)}
      />
    </>
  );
}

function AccountSectionSkeleton({ bodyHeight }: { bodyHeight: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-1.5 border-b border-border px-5 py-4">
        <div className="h-4.5 w-28 rounded-sm bg-muted motion-safe:animate-pulse" />
        <div className="h-4 w-64 max-w-full rounded-sm bg-muted motion-safe:animate-pulse" />
      </div>
      <div className="p-5">
        <div
          className={`w-full rounded-lg bg-muted motion-safe:animate-pulse ${bodyHeight}`}
        />
      </div>
    </div>
  );
}

export function AccountSectionsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5">
      <AccountSectionSkeleton bodyHeight="h-40" />
      <AccountSectionSkeleton bodyHeight="h-24" />
      <AccountSectionSkeleton bodyHeight="h-20" />
      <AccountSectionSkeleton bodyHeight="h-44" />
      <AccountSectionSkeleton bodyHeight="h-24" />
      <AccountSectionSkeleton bodyHeight="h-18" />
    </div>
  );
}

function ProfileDetailsSection({ user }: { user: ClerkUser }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedFirst = user.firstName ?? "";
  const savedLast = user.lastName ?? "";

  const [firstName, setFirstName] = useState(savedFirst);
  const [lastName, setLastName] = useState(savedLast);
  const [fieldError, setFieldError] = useState<{
    field?: "firstName" | "lastName";
    message: string;
  } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isUpdatingPhoto, setIsUpdatingPhoto] = useState(false);

  const summary = getAccountSummary(user);
  const isDirty =
    firstName.trim() !== savedFirst.trim() ||
    lastName.trim() !== savedLast.trim();

  async function onSaveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !isDirty) return;
    setFieldError(null);
    setStatus(null);
    setIsSaving(true);
    try {
      const result = await updateAccountNameAction({ firstName, lastName });
      if (!result.ok) {
        setFieldError({ field: result.field, message: result.error });
        return;
      }
      await user.reload();
      router.refresh();
      setStatus("Profile saved.");
    } catch {
      setFieldError({ message: "We couldn't update your profile. Try again." });
    } finally {
      setIsSaving(false);
    }
  }

  async function onChoosePhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || isUpdatingPhoto) return;

    const validationError = validateProfileImage(file);
    if (validationError) {
      setPhotoError(validationError);
      return;
    }

    setPhotoError(null);
    setIsUpdatingPhoto(true);
    try {
      await user.setProfileImage({ file });
      await user.reload();
      router.refresh();
    } catch {
      setPhotoError("We couldn't upload that photo. Try another image.");
    } finally {
      setIsUpdatingPhoto(false);
    }
  }

  async function onRemovePhoto() {
    if (isUpdatingPhoto || !user.hasImage) return;
    setPhotoError(null);
    setIsUpdatingPhoto(true);
    try {
      await user.setProfileImage({ file: null });
      await user.reload();
      router.refresh();
    } catch {
      setPhotoError("We couldn't remove your photo. Try again.");
    } finally {
      setIsUpdatingPhoto(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Profile
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Your name and photo across the skateshop dashboard.
        </p>
      </div>

      <div className="flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-center gap-4">
          <AccountAvatar
            initials={summary.initials}
            imageUrl={summary.imageUrl}
            size="lg"
          />
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                aria-label="Upload profile photo"
                onChange={(event) => {
                  void onChoosePhoto(event);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isUpdatingPhoto}
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadIcon aria-hidden="true" className="size-3.5" />
                {isUpdatingPhoto ? "Uploading…" : "Upload photo"}
              </Button>
              {user.hasImage ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isUpdatingPhoto}
                  onClick={() => {
                    void onRemovePhoto();
                  }}
                >
                  Remove
                </Button>
              ) : null}
            </div>
            <p className="text-xs leading-4 text-muted-foreground">
              PNG, JPEG, WebP or GIF up to 10 MB.
            </p>
            {photoError ? (
              <p role="alert" className="text-xs leading-4 text-destructive">
                {photoError}
              </p>
            ) : null}
          </div>
        </div>

        <form onSubmit={onSaveName} className="flex flex-col gap-4">
          {fieldError && !fieldError.field ? (
            <div
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm leading-5 text-destructive dark:bg-destructive/20"
            >
              {fieldError.message}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              data-invalid={
                fieldError?.field === "firstName" ? true : undefined
              }
            >
              <FieldLabel htmlFor="account-first-name">First name</FieldLabel>
              <Input
                id="account-first-name"
                name="firstName"
                autoComplete="given-name"
                maxLength={maxAccountNameLength}
                value={firstName}
                onChange={(event) => {
                  setFirstName(event.target.value);
                  setStatus(null);
                }}
                aria-invalid={
                  fieldError?.field === "firstName" ? true : undefined
                }
                aria-describedby={
                  fieldError?.field === "firstName"
                    ? "account-first-name-error"
                    : undefined
                }
              />
              {fieldError?.field === "firstName" ? (
                <FieldError id="account-first-name-error">
                  {fieldError.message}
                </FieldError>
              ) : null}
            </Field>

            <Field
              data-invalid={fieldError?.field === "lastName" ? true : undefined}
            >
              <FieldLabel htmlFor="account-last-name">Last name</FieldLabel>
              <Input
                id="account-last-name"
                name="lastName"
                autoComplete="family-name"
                maxLength={maxAccountNameLength}
                value={lastName}
                onChange={(event) => {
                  setLastName(event.target.value);
                  setStatus(null);
                }}
                aria-invalid={
                  fieldError?.field === "lastName" ? true : undefined
                }
                aria-describedby={
                  fieldError?.field === "lastName"
                    ? "account-last-name-error"
                    : undefined
                }
              />
              {fieldError?.field === "lastName" ? (
                <FieldError id="account-last-name-error">
                  {fieldError.message}
                </FieldError>
              ) : null}
            </Field>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p
              role="status"
              aria-live="polite"
              className="text-[0.8125rem] leading-4.5 text-muted-foreground"
            >
              {status ?? (isDirty ? "Unsaved changes." : "")}
            </p>
            <Button type="submit" size="sm" disabled={isSaving || !isDirty}>
              {isSaving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}

function EmailsSection({
  user,
  onNeedsReverification,
}: {
  user: ClerkUser;
  onNeedsReverification: NeedsReverificationHandler;
}) {
  const t = useAuthMessages();
  const router = useRouter();
  const addEmailButtonRef = useRef<HTMLButtonElement>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);

  const createEmail = useReverification(
    (email: string) => user.createEmailAddress({ email }),
    { onNeedsReverification },
  );
  const setPrimaryEmail = useReverification(
    (emailId: string) => user.update({ primaryEmailAddressId: emailId }),
    { onNeedsReverification },
  );
  const destroyEmail = useReverification(
    (email: ClerkEmailAddress) => email.destroy(),
    { onNeedsReverification },
  );

  const verifyingEmail = verifyingId
    ? (user.emailAddresses.find((entry) => entry.id === verifyingId) ?? null)
    : null;

  async function onAddEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    const invalid = checkForm(event.currentTarget);
    if (invalid) {
      setError(invalid);
      return;
    }
    const email = readField(event.currentTarget, "email").trim();
    setError(null);
    setIsPending(true);
    let created: ClerkEmailAddress | null = null;
    try {
      created = await createEmail(email);
      await created.prepareVerification({ strategy: "email_code" });
      await user.reload();
      setIsAdding(false);
      setVerifyingId(created.id);
    } catch (error) {
      if (created) {
        await user.reload().catch(() => undefined);
        setIsAdding(false);
      }
      if (!isReverificationCancelledError(error)) {
        const parsed = getAuthError(error);
        setError(created ? { ...parsed, field: null } : parsed);
      }
    } finally {
      setIsPending(false);
    }
  }

  async function onStartVerify(email: ClerkEmailAddress) {
    if (busyId) return;
    setError(null);
    setBusyId(email.id);
    try {
      await email.prepareVerification({ strategy: "email_code" });
      setIsAdding(false);
      setVerifyingId(email.id);
    } catch (error) {
      setError(getAuthError(error));
    } finally {
      setBusyId(null);
    }
  }

  async function onVerifyCode(code: string) {
    if (!verifyingEmail || isPending) return;
    setError(null);
    setIsPending(true);
    try {
      await verifyingEmail.attemptVerification({ code });
      await user.reload();
      router.refresh();
      setVerifyingId(null);
    } catch (error) {
      setError(getAuthError(error));
    } finally {
      setIsPending(false);
    }
  }

  async function onMakePrimary(email: ClerkEmailAddress) {
    if (busyId) return;
    setError(null);
    setBusyId(email.id);
    try {
      await setPrimaryEmail(email.id);
      await user.reload();
      router.refresh();
    } catch (error) {
      if (!isReverificationCancelledError(error)) {
        setError(getAuthError(error));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function onRemoveEmail(email: ClerkEmailAddress) {
    if (busyId) return;
    setError(null);
    setBusyId(email.id);
    try {
      await destroyEmail(email);
      await user.reload();
      router.refresh();
      if (verifyingId === email.id) setVerifyingId(null);
    } catch (error) {
      if (!isReverificationCancelledError(error)) {
        setError(getAuthError(error));
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-sm leading-4.5 font-medium text-foreground">
            Email addresses
          </h2>
          <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
            Emails you can use to sign in and receive account notices.
          </p>
        </div>
        {!isAdding && !verifyingEmail ? (
          <Button
            ref={addEmailButtonRef}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setError(null);
              setIsAdding(true);
            }}
          >
            <PlusIcon aria-hidden="true" className="size-3.5" />
            Add email
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col">
        {error && !error.field ? (
          <div className="px-5 pt-4">
            <FormAlert error={error} />
          </div>
        ) : null}

        <ul className="divide-y divide-border">
          {user.emailAddresses.map((entry) => {
            const isPrimary = entry.id === user.primaryEmailAddressId;
            const isVerified = entry.verification.status === "verified";
            const isRowBusy = busyId === entry.id;

            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    dir="ltr"
                    className="truncate text-[0.8125rem] leading-4.5 font-medium text-foreground"
                  >
                    {entry.emailAddress}
                  </span>
                  {isPrimary ? (
                    <Badge variant="secondary">Primary</Badge>
                  ) : null}
                  {!isVerified ? (
                    <Badge variant="outline">Unverified</Badge>
                  ) : null}
                </div>

                {!isPrimary ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {isVerified ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isRowBusy}
                        onClick={() => {
                          void onMakePrimary(entry);
                        }}
                      >
                        Make primary
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isRowBusy}
                        onClick={() => {
                          void onStartVerify(entry);
                        }}
                      >
                        Verify
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isRowBusy}
                      onClick={() => {
                        void onRemoveEmail(entry);
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {isAdding ? (
          <form
            noValidate
            onSubmit={onAddEmail}
            className="flex flex-col gap-4 border-t border-border bg-muted/30 p-5"
          >
            <div className="max-w-sm">
              <EmailField error={error} isAutoFocused />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending ? "Sending code…" : "Send verification code"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={() => {
                  setError(null);
                  setIsAdding(false);
                  requestAnimationFrame(() =>
                    addEmailButtonRef.current?.focus(),
                  );
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : null}

        {verifyingEmail ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const invalid = checkForm(event.currentTarget);
              if (invalid) {
                setError(invalid);
                return;
              }
              void onVerifyCode(readField(event.currentTarget, "code"));
            }}
            className="flex flex-col gap-4 border-t border-border bg-muted/30 p-5"
          >
            <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
              Enter the 6-digit code sent to{" "}
              <span dir="ltr" className="font-medium text-foreground">
                {verifyingEmail.emailAddress}
              </span>
              .
            </p>
            <div className="max-w-xs">
              <CodeField
                label={t("code")}
                error={error}
                isPending={isPending}
                onComplete={(code) => {
                  void onVerifyCode(code);
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending ? "Verifying…" : "Verify email"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={() => {
                    setError(null);
                    setVerifyingId(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
              <ResendButton
                label={t("resend")}
                countdownLabel={(seconds) => t("resendIn", { seconds })}
                sentLabel={t("codeSent")}
                onResend={async () => {
                  setError(null);
                  try {
                    await verifyingEmail.prepareVerification({
                      strategy: "email_code",
                    });
                    return true;
                  } catch (error) {
                    setError(getAuthError(error));
                    return false;
                  }
                }}
              />
            </div>
          </form>
        ) : null}
      </div>
    </section>
  );
}

function ConnectedAccountsSection({
  user,
  onNeedsReverification,
}: {
  user: ClerkUser;
  onNeedsReverification: NeedsReverificationHandler;
}) {
  const searchParams = useSearchParams();
  const isReturningFromGoogle = searchParams.get("oauth") === "google";
  const [error, setError] = useState<AuthError | null>(() => {
    if (!isReturningFromGoogle) return null;
    const failed = user.unverifiedExternalAccounts.find(
      (account) => account.provider === "google" && account.verification?.error,
    );
    return failed?.verification?.error
      ? getAuthError(failed.verification.error)
      : null;
  });
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!isReturningFromGoogle) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("oauth");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [isReturningFromGoogle]);

  const googleAccount =
    user.verifiedExternalAccounts.find(
      (account) => account.provider === "google",
    ) ?? null;
  const displayedError = error;

  const connectGoogle = useReverification(
    async () => {
      for (const stale of user.unverifiedExternalAccounts) {
        if (stale.provider === "google") {
          await stale.destroy().catch(() => undefined);
        }
      }
      return user.createExternalAccount({
        strategy: "oauth_google",
        redirectUrl: `${window.location.origin}/account?oauth=google`,
      });
    },
    { onNeedsReverification },
  );

  const disconnectGoogle = useReverification(
    () => {
      if (!googleAccount) return Promise.resolve();
      return googleAccount.destroy();
    },
    { onNeedsReverification },
  );

  async function onConnect() {
    if (isBusy) return;
    setError(null);
    setIsBusy(true);
    try {
      const created = await connectGoogle();
      const redirectUrl = created.verification?.externalVerificationRedirectURL;
      if (redirectUrl) {
        window.location.assign(redirectUrl.href);
        return;
      }
      await user.reload();
    } catch (error) {
      if (!isReverificationCancelledError(error)) {
        setError(getAuthError(error));
      }
    } finally {
      setIsBusy(false);
    }
  }

  async function onDisconnect() {
    if (isBusy || !googleAccount) return;
    setError(null);
    setIsBusy(true);
    try {
      await disconnectGoogle();
      await user.reload();
    } catch (error) {
      if (!isReverificationCancelledError(error)) {
        setError(getAuthError(error));
      }
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Connected accounts
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Link Google to sign in with one click.
        </p>
      </div>

      <div className="flex flex-col gap-4 p-5">
        <FormAlert error={displayedError} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
              <GoogleMark />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[0.8125rem] leading-4.5 font-medium text-foreground">
                  Google
                </span>
                {googleAccount ? (
                  <Badge variant="secondary">Connected</Badge>
                ) : null}
              </div>
              <span
                dir={googleAccount?.emailAddress ? "ltr" : undefined}
                className="truncate text-xs leading-4 text-muted-foreground"
              >
                {googleAccount?.emailAddress || "Not connected"}
              </span>
            </div>
          </div>

          {googleAccount ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => {
                void onDisconnect();
              }}
            >
              {isBusy ? "Disconnecting…" : "Disconnect"}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => {
                void onConnect();
              }}
            >
              {isBusy ? "Connecting…" : "Connect Google"}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
