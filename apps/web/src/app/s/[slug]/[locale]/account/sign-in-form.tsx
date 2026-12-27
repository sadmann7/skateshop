"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@skateshop/ui/components/input-otp";
import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";

import { signIn, type SignInState } from "./actions";
import {
  accountInput,
  accountLabel,
  accountTextButton,
  getPrimaryButtonProps,
} from "./styles";

type SignInError = NonNullable<SignInState["error"]>;

interface SignInFormProps {
  slug: string;
  locale: string;
  next: string;
  hasAccent: boolean;
  labels: Record<
    | "email"
    | "sendCode"
    | "sending"
    | "guestNote"
    | "codeHeading"
    | "codeIntro"
    | "code"
    | "verify"
    | "verifying"
    | "resend"
    | "otherEmail"
    | "resent",
    string
  >;
  errors: Record<SignInError, string>;
}

const codeLength = 6;

export function SignInForm({
  slug,
  locale,
  next,
  hasAccent,
  labels,
  errors,
}: SignInFormProps) {
  const id = React.useId();
  const [state, formAction, isPending] = React.useActionState(
    signIn.bind(null, slug, locale),
    null,
  );
  const emailRef = React.useRef<HTMLInputElement>(null);
  const codeFormRef = React.useRef<HTMLFormElement>(null);
  const error = state?.error ?? null;
  const errorId = `${id}-error`;
  const codeIntroId = `${id}-code-intro`;

  React.useEffect(() => {
    if (state?.step === "email") emailRef.current?.focus();
  }, [state]);

  if (state?.step !== "code") {
    const isEmailError = error === "emailInvalid";
    return (
      <form action={formAction} noValidate className="flex flex-col gap-4">
        <input type="hidden" name="intent" value="send" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-email`} className={accountLabel}>
            {labels.email}
          </label>
          <input
            ref={emailRef}
            id={`${id}-email`}
            name="email"
            type="email"
            dir="ltr"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            maxLength={254}
            required
            defaultValue={state?.email}
            aria-invalid={isEmailError ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(accountInput, "h-11 lg:h-10 rtl:text-right")}
          />
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-sm/5 text-(--s-error)">
            {errors[error]}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={isPending}
          {...getPrimaryButtonProps(hasAccent)}
        >
          {isPending ? labels.sending : labels.sendCode}
        </Button>
        <p className="text-[13px]/5 text-(--s-soft)">{labels.guestNote}</p>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base/6 font-semibold text-(--s-foreground)">
          {labels.codeHeading}
        </h2>
        <p
          id={codeIntroId}
          className="text-sm/5 text-pretty wrap-anywhere text-(--s-body)"
        >
          {labels.codeIntro.replace("{email}", "⁨" + state.email + "⁩")}
        </p>
      </div>
      <form
        ref={codeFormRef}
        action={formAction}
        noValidate
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="intent" value="verify" />
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-code`} className={accountLabel}>
            {labels.code}
          </label>
          <InputOTP
            key={state.at}
            id={`${id}-code`}
            name="code"
            maxLength={codeLength}
            required
            autoFocus
            readOnly={isPending}
            onValueCommit={() => codeFormRef.current?.requestSubmit()}
            aria-invalid={error ? true : undefined}
            aria-describedby={cn(error && errorId, codeIntroId)}
          >
            <InputOTPGroup className="w-full" dir="ltr">
              {Array.from({ length: codeLength }, (_, index) => (
                <InputOTPSlot
                  key={index}
                  index={index}
                  className="h-12 flex-1 border-(--s-control-line) bg-(--s-background) text-lg text-(--s-foreground) tabular-nums group-has-aria-invalid/input-otp:border-(--s-error) first:rounded-s-(--s-radius-button) last:rounded-e-(--s-radius-button) data-[active=true]:border-(--s-foreground) data-[active=true]:ring-(--s-ring)"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-sm/5 text-(--s-error)">
            {errors[error]}
          </p>
        ) : state.isResent ? (
          <p role="status" className="text-sm/5 text-(--s-body)">
            {labels.resent}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={isPending}
          {...getPrimaryButtonProps(hasAccent)}
        >
          {isPending ? labels.verifying : labels.verify}
        </Button>
      </form>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <form action={formAction}>
          <input type="hidden" name="intent" value="resend" />
          <button
            type="submit"
            disabled={isPending}
            className={accountTextButton}
          >
            {labels.resend}
          </button>
        </form>
        <form action={formAction}>
          <input type="hidden" name="intent" value="restart" />
          <input type="hidden" name="email" value={state.email} />
          <button
            type="submit"
            disabled={isPending}
            className={accountTextButton}
          >
            {labels.otherEmail}
          </button>
        </form>
      </div>
    </div>
  );
}
