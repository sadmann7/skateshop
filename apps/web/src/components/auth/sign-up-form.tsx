"use client";

import { useAuth, useSignUp } from "@clerk/nextjs";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { type AuthError, getAuthError } from "@/lib/auth-errors";
import { signUpDestination } from "@/lib/auth-redirect";

import {
  AuthHeading,
  checkForm,
  CodeField,
  EmailField,
  FormAlert,
  GoogleButton,
  OrSeparator,
  PasswordField,
  readField,
  ResendButton,
  SubmitButton,
  TextButton,
} from "./auth-fields";
import { useAuthMessages } from "./auth-messages";
import { useAuthNavigation } from "./use-auth-navigation";

type Step = "start" | "verify-email" | "unsupported";

const signedInCodes = new Set([
  "session_exists",
  "identifier_already_signed_in",
]);

export function SignUpForm({ isResuming }: { isResuming: boolean }) {
  const t = useAuthMessages();
  const { signUp, fetchStatus } = useSignUp();
  const { isLoaded, isSignedIn } = useAuth();
  const navigation = useAuthNavigation(signUpDestination);
  const ticket = useSearchParams().get("__clerk_ticket");
  const [step, setStep] = useState<Step>("start");
  const [error, setError] = useState<AuthError | null>(null);
  const hasStarted = useRef(false);

  const isPending = !isLoaded || fetchStatus === "fetching";
  const emailAddress = signUp.emailAddress ?? "";

  function goTo(next: Step) {
    setError(null);
    setStep(next);
  }

  function fail(cause: unknown) {
    const authError = getAuthError(cause);
    if (signedInCodes.has(authError.code)) {
      navigation.replace(navigation.getDestination());
      return;
    }
    setError(authError);
  }

  async function sendEmailCode() {
    const { error } = await signUp.verifications.sendEmailCode();
    if (error) {
      fail(error);
      return false;
    }
    goTo("verify-email");
    return true;
  }

  async function continueSignUp() {
    if (signUp.status === "complete") {
      const { error } = await signUp.finalize({
        navigate: navigation.navigate,
      });
      if (error) fail(error);
      return;
    }
    if (signUp.unverifiedFields.includes("email_address")) {
      await sendEmailCode();
      return;
    }
    if (!signUp.id) {
      goTo("start");
      return;
    }
    goTo("unsupported");
  }

  async function signUpWithGoogle() {
    const { error } = await signUp.sso({
      strategy: "oauth_google",
      redirectUrl: navigation.getAbsoluteUrl(navigation.getDestination()),
      redirectCallbackUrl: navigation.getAbsoluteUrl(
        navigation.withRedirect("/sign-in/sso-callback"),
      ),
    });
    if (error) fail(error);
  }

  async function submitAccount(form: HTMLFormElement) {
    const { error } = await signUp.password({
      emailAddress: readField(form, "email").trim(),
      password: readField(form, "password"),
    });
    if (error) return fail(error);
    await continueSignUp();
  }

  async function verifyEmail(code: string) {
    if (!code || fetchStatus === "fetching") return;
    const { error } = await signUp.verifications.verifyEmailCode({ code });
    if (error) return fail(error);
    await continueSignUp();
  }

  async function startOver() {
    await signUp.reset();
    goTo("start");
  }

  const onReady = useEffectEvent(async () => {
    if (isSignedIn) {
      navigation.replace(navigation.getDestination());
      return;
    }
    if (ticket) {
      const { error } = await signUp.ticket({ ticket });
      if (error) return fail(error);
      await continueSignUp();
    } else if (isResuming) {
      const externalError = signUp.verifications.externalAccount.error;
      if (externalError) return fail(externalError);
      await continueSignUp();
    }
  });

  useEffect(() => {
    if (!isLoaded || hasStarted.current) return;
    hasStarted.current = true;
    void onReady();
  }, [isLoaded]);

  if (step === "verify-email") {
    return (
      <div key={step} className="flex flex-col gap-6">
        <AuthHeading
          title={t("verifyEmailTitle")}
          description={t("verifyEmailDescription", { email: emailAddress })}
        />
        <FormAlert error={error} />
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const invalid = checkForm(event.currentTarget);
            if (invalid) {
              setError(invalid);
              return;
            }
            void verifyEmail(readField(event.currentTarget, "code").trim());
          }}
          className="flex flex-col gap-4"
        >
          <CodeField
            label={t("code")}
            error={error}
            isPending={isPending}
            onComplete={(code) => void verifyEmail(code)}
          />
          <SubmitButton isPending={isPending}>{t("continue")}</SubmitButton>
        </form>
        <ResendButton
          label={t("resend")}
          countdownLabel={(seconds) => t("resendIn", { seconds })}
          sentLabel={t("codeSent")}
          onResend={sendEmailCode}
        />
        <TextButton isDisabled={isPending} onPress={() => void startOver()}>
          {t("changeEmail")}
        </TextButton>
      </div>
    );
  }

  if (step === "unsupported") {
    return (
      <div key={step} className="flex flex-col gap-6">
        <AuthHeading
          title={t("signUpTitle")}
          description={t("unsupportedStep")}
          isFocused
        />
        <FormAlert error={error} />
        <TextButton isDisabled={isPending} onPress={() => void startOver()}>
          {t("back")}
        </TextButton>
      </div>
    );
  }

  return (
    <div key={step} className="flex flex-col gap-6">
      <AuthHeading
        title={t("signUpTitle")}
        description={t("signUpDescription")}
      />
      <FormAlert error={error} />
      <GoogleButton
        isDisabled={isPending}
        onPress={() => void signUpWithGoogle()}
      />
      <OrSeparator />
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const invalid = checkForm(event.currentTarget);
          if (invalid) {
            setError(invalid);
            return;
          }
          void submitAccount(event.currentTarget);
        }}
        className="flex flex-col gap-4"
      >
        <EmailField defaultValue={emailAddress} error={error} isAutoFocused />
        <PasswordField
          label={t("password")}
          isNew
          description={t("newPasswordHint")}
          error={error}
        />
        <div id="clerk-captcha" className="empty:hidden" />
        <SubmitButton isPending={isPending}>{t("continue")}</SubmitButton>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        {t("haveAccount")}{" "}
        <Link
          href={navigation.withRedirect("/sign-in")}
          className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {t("signInLink")}
        </Link>
      </p>
    </div>
  );
}
