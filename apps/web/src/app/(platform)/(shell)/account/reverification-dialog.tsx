"use client";

import { useSession } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@skateshop/ui/components/dialog";
import { XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import {
  checkForm,
  CodeField,
  FormAlert,
  PasswordField,
  readField,
  ResendButton,
  TextButton,
} from "@/components/auth/auth-fields";
import { useAuthMessages } from "@/components/auth/auth-messages";
import { type AuthError, getAuthError } from "@/lib/auth-errors";

type ActiveSession = NonNullable<ReturnType<typeof useSession>["session"]>;
type SessionVerification = Awaited<
  ReturnType<ActiveSession["startVerification"]>
>;
type VerificationLevel = Parameters<
  ActiveSession["startVerification"]
>[0]["level"];
type FirstFactor = NonNullable<
  SessionVerification["supportedFirstFactors"]
>[number];
type EmailCodeFirstFactor = Extract<FirstFactor, { strategy: "email_code" }>;

export interface ReverificationRequest {
  id: number;
  level: VerificationLevel | undefined;
  complete: () => void;
  cancel: () => void;
}

type ReverificationMode = "loading" | "password" | "email-code" | "unsupported";

function findEmailCodeFactor(
  verification: SessionVerification | null,
): EmailCodeFirstFactor | null {
  const factor = verification?.supportedFirstFactors?.find(
    (entry): entry is EmailCodeFirstFactor => entry.strategy === "email_code",
  );
  return factor ?? null;
}

function hasPasswordFactor(verification: SessionVerification | null) {
  return Boolean(
    verification?.supportedFirstFactors?.some(
      (entry) => entry.strategy === "password",
    ),
  );
}

interface ReverificationDialogProps {
  request: ReverificationRequest | null;
  onClose: () => void;
}

export function ReverificationDialog({
  request,
  onClose,
}: ReverificationDialogProps) {
  if (!request) return null;
  return (
    <ReverificationDialogSession
      key={request.id}
      request={request}
      onClose={onClose}
    />
  );
}

function ReverificationDialogSession({
  request,
  onClose,
}: {
  request: ReverificationRequest;
  onClose: () => void;
}) {
  const t = useAuthMessages();
  const { session } = useSession();
  const [mode, setMode] = useState<ReverificationMode>("loading");
  const [verification, setVerification] = useState<SessionVerification | null>(
    null,
  );
  const [error, setError] = useState<AuthError | null>(null);
  const [isPending, setIsPending] = useState(false);
  const settledRef = useRef(false);
  const startedRef = useRef(false);

  const emailFactor = findEmailCodeFactor(verification);
  const canUsePassword = hasPasswordFactor(verification);

  function finishComplete() {
    if (settledRef.current) return;
    settledRef.current = true;
    request.complete();
    onClose();
  }

  function finishCancel() {
    if (settledRef.current) return;
    settledRef.current = true;
    request.cancel();
    onClose();
  }

  const startVerificationOnce = useEffectEvent(async () => {
    if (!session) return;
    try {
      const started = await session.startVerification({
        level: request.level ?? "first_factor",
      });
      if (settledRef.current) return;
      if (started.status === "complete") {
        finishComplete();
        return;
      }
      setVerification(started);
      if (hasPasswordFactor(started)) {
        setMode("password");
        return;
      }
      const email = findEmailCodeFactor(started);
      if (email) {
        await session.prepareFirstFactorVerification({
          strategy: "email_code",
          emailAddressId: email.emailAddressId,
        });
        if (settledRef.current) return;
        setMode("email-code");
        return;
      }
      setMode("unsupported");
    } catch (error) {
      if (settledRef.current) return;
      setError(getAuthError(error));
      setMode("unsupported");
    }
  });

  const sessionId = session?.id;

  useEffect(() => {
    if (!sessionId || startedRef.current) return;
    startedRef.current = true;
    void startVerificationOnce();
  }, [sessionId]);

  async function onSubmitPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || isPending) return;
    const invalid = checkForm(event.currentTarget);
    if (invalid) {
      setError(invalid);
      return;
    }
    const password = readField(event.currentTarget, "password");
    setError(null);
    setIsPending(true);
    try {
      const result = await session.attemptFirstFactorVerification({
        strategy: "password",
        password,
      });
      if (result.status === "complete") {
        finishComplete();
      } else {
        setError({
          code: "reverification_incomplete",
          field: null,
          message: "unknown",
        });
      }
    } catch (error) {
      setError(getAuthError(error));
    } finally {
      setIsPending(false);
    }
  }

  async function onSendEmailCode() {
    if (!session || !emailFactor || isPending) return false;
    setError(null);
    setIsPending(true);
    try {
      await session.prepareFirstFactorVerification({
        strategy: "email_code",
        emailAddressId: emailFactor.emailAddressId,
      });
      setMode("email-code");
      return true;
    } catch (error) {
      setError(getAuthError(error));
      return false;
    } finally {
      setIsPending(false);
    }
  }

  async function onVerifyCode(code: string) {
    if (!session || isPending) return;
    setError(null);
    setIsPending(true);
    try {
      const result = await session.attemptFirstFactorVerification({
        strategy: "email_code",
        code,
      });
      if (result.status === "complete") {
        finishComplete();
      } else {
        setError({
          code: "reverification_incomplete",
          field: "code",
          message: "codeIncorrect",
        });
      }
    } catch (error) {
      setError(getAuthError(error));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog
      open
      dismissible={!isPending}
      onOpenChange={(open) => {
        if (!open) finishCancel();
      }}
    >
      <DialogBackdrop />
      <DialogContent className="fixed inset-0 m-auto flex h-fit w-[calc(100%-2rem)] max-w-md flex-col gap-5 rounded-xl bg-popover p-6 text-foreground shadow-edge-popover">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <DialogTitle className="text-base leading-6 font-medium text-foreground">
              Confirm it&apos;s you
            </DialogTitle>
            <DialogDescription className="text-sm leading-5 text-muted-foreground">
              {mode === "email-code" && emailFactor
                ? `Enter the 6-digit code sent to ${emailFactor.safeIdentifier}.`
                : "Verify your identity before making this change."}
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close"
            disabled={isPending}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </DialogClose>
        </div>

        <FormAlert error={error} />

        {mode === "loading" ? (
          <p className="py-4 text-sm text-muted-foreground">
            Checking verification options…
          </p>
        ) : mode === "password" ? (
          <form
            noValidate
            onSubmit={onSubmitPassword}
            className="flex flex-col gap-4"
          >
            <PasswordField label={t("password")} isAutoFocused error={error} />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {emailFactor ? (
                <TextButton
                  isDisabled={isPending}
                  onPress={() => {
                    void onSendEmailCode();
                  }}
                >
                  Email me a code instead
                </TextButton>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={finishCancel}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending ? "Verifying…" : "Continue"}
                </Button>
              </div>
            </div>
          </form>
        ) : mode === "email-code" ? (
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
            className="flex flex-col gap-4"
          >
            <CodeField
              label={t("code")}
              error={error}
              isPending={isPending}
              onComplete={(code) => {
                void onVerifyCode(code);
              }}
            />
            <ResendButton
              label={t("resend")}
              countdownLabel={(seconds) => t("resendIn", { seconds })}
              sentLabel={t("codeSent")}
              onResend={onSendEmailCode}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {canUsePassword ? (
                <TextButton
                  isDisabled={isPending}
                  onPress={() => {
                    setError(null);
                    setMode("password");
                  }}
                >
                  Use your password instead
                </TextButton>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={finishCancel}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending ? "Verifying…" : "Verify"}
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Sign out and sign back in to confirm this change.
            </p>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={finishCancel}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
