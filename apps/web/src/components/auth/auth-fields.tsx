"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldSeparator,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@skateshop/ui/components/input-otp";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@skateshop/ui/components/password-input";
import { useEffect, useRef, useState } from "react";

import { type AuthError, getConstraintError } from "@/lib/auth-errors";

import { useAuthErrorMessage, useAuthMessages } from "./auth-messages";

const codeLength = 6;
const resendCooldownSeconds = 30;

function describedBy(...ids: (string | false | null | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

export function readField(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name);
  return typeof value === "string" ? value : "";
}

export function checkForm(form: HTMLFormElement) {
  const invalid = getConstraintError(form.querySelectorAll("input"));
  if (!invalid) return null;
  invalid.control.focus();
  return invalid.error;
}

export function AuthHeading({
  title,
  description,
  isFocused,
}: {
  title: string;
  description?: React.ReactNode;
  isFocused?: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (isFocused) headingRef.current?.focus();
  }, [isFocused]);

  return (
    <div className="flex flex-col gap-1.5">
      <h1
        ref={headingRef}
        tabIndex={isFocused ? -1 : undefined}
        className="text-xl leading-7 font-semibold tracking-tight text-foreground outline-none"
      >
        {title}
      </h1>
      {description && (
        <p className="text-sm leading-5 text-pretty text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}

export function FormAlert({ error }: { error: AuthError | null }) {
  const errorMessage = useAuthErrorMessage();
  if (!error || error.field) return null;
  return (
    <div
      role="alert"
      className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm leading-5 text-destructive dark:bg-destructive/20"
    >
      {errorMessage(error)}
    </div>
  );
}

export function GoogleButton({
  isDisabled,
  onPress,
}: {
  isDisabled: boolean;
  onPress: () => void;
}) {
  const t = useAuthMessages();
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      disabled={isDisabled}
      onClick={onPress}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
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
      {t("google")}
    </Button>
  );
}

export function OrSeparator() {
  const t = useAuthMessages();
  return (
    <FieldSeparator className="*:data-[slot=field-separator-content]:bg-background sm:*:data-[slot=field-separator-content]:bg-card">
      {t("or")}
    </FieldSeparator>
  );
}

export function SubmitButton({
  isPending,
  children,
}: {
  isPending: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      size="lg"
      className="w-full"
      disabled={isPending}
      aria-busy={isPending || undefined}
    >
      {children}
    </Button>
  );
}

export function TextButton({
  onPress,
  isDisabled,
  children,
}: {
  onPress: () => void;
  isDisabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="link"
      className="h-auto self-center p-0 text-[0.8125rem] font-medium text-muted-foreground hover:text-foreground"
      disabled={isDisabled}
      onClick={onPress}
    >
      {children}
    </Button>
  );
}

export function EmailField({
  defaultValue,
  error,
  isAutoFocused,
}: {
  defaultValue?: string;
  error: AuthError | null;
  isAutoFocused?: boolean;
}) {
  const t = useAuthMessages();
  const errorMessage = useAuthErrorMessage();
  const fieldError = error?.field === "email" ? error : null;
  return (
    <Field data-invalid={fieldError ? true : undefined}>
      <FieldLabel htmlFor="auth-email">{t("email")}</FieldLabel>
      <Input
        id="auth-email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        spellCheck={false}
        placeholder={t("emailPlaceholder")}
        defaultValue={defaultValue}
        autoFocus={isAutoFocused}
        required
        className="h-10"
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={describedBy(fieldError && "auth-email-error")}
      />
      {fieldError && (
        <FieldError id="auth-email-error">
          {errorMessage(fieldError)}
        </FieldError>
      )}
    </Field>
  );
}

export function PasswordField({
  label,
  isNew,
  isAutoFocused,
  username,
  error,
  description,
  action,
}: {
  label: string;
  isNew?: boolean;
  isAutoFocused?: boolean;
  username?: string;
  error: AuthError | null;
  description?: string;
  action?: React.ReactNode;
}) {
  const t = useAuthMessages();
  const errorMessage = useAuthErrorMessage();
  const fieldError = error?.field === "password" ? error : null;
  return (
    <Field data-invalid={fieldError ? true : undefined}>
      {username !== undefined && (
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={username}
          readOnly
          hidden
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor="auth-password">{label}</FieldLabel>
        {action}
      </div>
      <PasswordInput
        name="password"
        autoComplete={isNew ? "new-password" : "current-password"}
        required
        className="h-10"
      >
        <PasswordInputControl
          id="auth-password"
          autoFocus={isAutoFocused}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={describedBy(
            description && "auth-password-description",
            fieldError && "auth-password-error",
          )}
        />
        <PasswordInputToggle aria-label={t("showPassword")} />
      </PasswordInput>
      {description && (
        <FieldDescription id="auth-password-description">
          {description}
        </FieldDescription>
      )}
      {fieldError && (
        <FieldError id="auth-password-error">
          {errorMessage(fieldError)}
        </FieldError>
      )}
    </Field>
  );
}

export function CodeField({
  label,
  error,
  isPending,
  onComplete,
}: {
  label: string;
  error: AuthError | null;
  isPending: boolean;
  onComplete: (code: string) => void;
}) {
  const errorMessage = useAuthErrorMessage();
  const fieldError = error?.field === "code" ? error : null;
  return (
    <Field data-invalid={fieldError ? true : undefined}>
      <FieldLabel htmlFor="auth-code">{label}</FieldLabel>
      <InputOTP
        id="auth-code"
        name="code"
        maxLength={codeLength}
        required
        autoFocus
        readOnly={isPending}
        onValueCommit={(value) => onComplete(value)}
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={describedBy(fieldError && "auth-code-error")}
      >
        <InputOTPGroup className="w-full">
          {Array.from({ length: codeLength }, (_, index) => (
            <InputOTPSlot
              key={index}
              index={index}
              className="h-11 flex-1 text-base"
            />
          ))}
        </InputOTPGroup>
      </InputOTP>
      {fieldError && (
        <FieldError id="auth-code-error">{errorMessage(fieldError)}</FieldError>
      )}
    </Field>
  );
}

export function BackupCodeField({
  label,
  error,
}: {
  label: string;
  error: AuthError | null;
}) {
  const errorMessage = useAuthErrorMessage();
  const fieldError = error?.field === "code" ? error : null;
  return (
    <Field data-invalid={fieldError ? true : undefined}>
      <FieldLabel htmlFor="auth-code">{label}</FieldLabel>
      <Input
        id="auth-code"
        name="code"
        autoComplete="one-time-code"
        spellCheck={false}
        required
        autoFocus
        className="h-10"
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={describedBy(fieldError && "auth-code-error")}
      />
      {fieldError && (
        <FieldError id="auth-code-error">{errorMessage(fieldError)}</FieldError>
      )}
    </Field>
  );
}

export function ResendButton({
  label,
  countdownLabel,
  sentLabel,
  onResend,
}: {
  label: string;
  countdownLabel: (seconds: number) => string;
  sentLabel: string;
  onResend: () => Promise<boolean>;
}) {
  const [secondsLeft, setSecondsLeft] = useState(resendCooldownSeconds);
  const [hasResent, setHasResent] = useState(false);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  return (
    <div className="flex flex-col items-center gap-1">
      <TextButton
        isDisabled={secondsLeft > 0 || isSending}
        onPress={async () => {
          setIsSending(true);
          const isSent = await onResend();
          setIsSending(false);
          if (isSent) {
            setHasResent(true);
            setSecondsLeft(resendCooldownSeconds);
          }
        }}
      >
        {secondsLeft > 0 ? countdownLabel(secondsLeft) : label}
      </TextButton>
      <p aria-live="polite" className="text-[0.8125rem] text-muted-foreground">
        {hasResent ? sentLabel : null}
      </p>
    </div>
  );
}

export function MethodList({
  methods,
  isDisabled,
}: {
  methods: { key: string; label: string; onPress: () => void }[];
  isDisabled: boolean;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {methods.map((method) => (
        <li key={method.key}>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            disabled={isDisabled}
            onClick={method.onPress}
          >
            {method.label}
          </Button>
        </li>
      ))}
    </ul>
  );
}
