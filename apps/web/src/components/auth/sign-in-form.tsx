"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { type AuthError, getAuthError } from "@/lib/auth-errors";
import { signInDestination } from "@/lib/auth-redirect";

import {
  checkForm,
  AuthHeading,
  BackupCodeField,
  CodeField,
  EmailField,
  FormAlert,
  GoogleButton,
  MethodList,
  OrSeparator,
  PasswordField,
  readField,
  ResendButton,
  SubmitButton,
  TextButton,
} from "./auth-fields";
import { useAuthMessages } from "./auth-messages";
import { useAuthNavigation } from "./use-auth-navigation";

type FirstFactor = "password" | "email_code" | "email_link";
type SecondFactor = "totp" | "phone_code" | "email_code" | "backup_code";

type Step =
  | { name: "start" }
  | { name: "password" }
  | { name: "methods" }
  | { name: "email-code" }
  | { name: "email-link" }
  | { name: "reset-code" }
  | { name: "new-password" }
  | { name: "second-factor"; strategy: SecondFactor }
  | { name: "second-factor-methods" }
  | { name: "unsupported" };

const firstFactorOrder: FirstFactor[] = [
  "password",
  "email_code",
  "email_link",
];
const secondFactorOrder: SecondFactor[] = [
  "totp",
  "phone_code",
  "email_code",
  "backup_code",
];
const signedInCodes = new Set([
  "session_exists",
  "identifier_already_signed_in",
]);

function getFirstFactors(signIn: {
  supportedFirstFactors: { strategy: string }[] | null;
}) {
  const strategies = new Set(
    (signIn.supportedFirstFactors ?? []).map((factor) => factor.strategy),
  );
  return firstFactorOrder.filter((strategy) => strategies.has(strategy));
}

function getSecondFactors(signIn: {
  supportedSecondFactors: { strategy: string }[] | null;
}) {
  const strategies = new Set(
    (signIn.supportedSecondFactors ?? []).map((factor) => factor.strategy),
  );
  return secondFactorOrder.filter((strategy) => strategies.has(strategy));
}

export function SignInForm({ isResuming }: { isResuming: boolean }) {
  const t = useAuthMessages();
  const { signIn } = useSignIn();
  const { isLoaded, isSignedIn } = useAuth();
  const navigation = useAuthNavigation(signInDestination);
  const ticket = useSearchParams().get("__clerk_ticket");
  const [step, setStep] = useState<Step>({ name: "start" });
  const [error, setError] = useState<AuthError | null>(null);
  const hasStarted = useRef(false);

  const [isWorking, setIsWorking] = useState(false);
  const isPending = !isLoaded || isWorking;
  const identifier = signIn.identifier ?? "";
  const firstFactors = getFirstFactors(signIn);
  const secondFactors = getSecondFactors(signIn);

  function run(task: () => Promise<unknown>) {
    if (isWorking) return;
    setIsWorking(true);
    void task().finally(() => setIsWorking(false));
  }

  function onSubmit(handler: (form: HTMLFormElement) => Promise<unknown>) {
    return (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const invalid = checkForm(form);
      if (invalid) {
        setError(invalid);
        return;
      }
      run(() => handler(form));
    };
  }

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

  async function finish() {
    const { error } = await signIn.finalize({ navigate: navigation.navigate });
    if (error) fail(error);
  }

  async function sendEmailCode() {
    const { error } = await signIn.emailCode.sendCode();
    if (error) {
      fail(error);
      return false;
    }
    goTo({ name: "email-code" });
    return true;
  }

  async function sendEmailLink() {
    const { error } = await signIn.emailLink.sendLink({
      verificationUrl: navigation.getAbsoluteUrl(
        navigation.withRedirect("/sign-in/verify"),
      ),
    });
    if (error) {
      fail(error);
      return false;
    }
    goTo({ name: "email-link" });
    return true;
  }

  async function startFirstFactor(strategy = getFirstFactors(signIn)[0]) {
    if (strategy === "password") return goTo({ name: "password" });
    if (strategy === "email_code") {
      await sendEmailCode();
    } else if (strategy === "email_link") {
      await sendEmailLink();
    } else {
      goTo({ name: "unsupported" });
    }
  }

  async function sendSecondFactorCode(strategy: SecondFactor) {
    if (strategy === "email_code") return signIn.mfa.sendEmailCode();
    if (strategy === "phone_code") return signIn.mfa.sendPhoneCode();
    return { error: null };
  }

  async function startSecondFactor(strategy = getSecondFactors(signIn)[0]) {
    if (!strategy) return goTo({ name: "unsupported" });
    const { error } = await sendSecondFactorCode(strategy);
    if (error) return fail(error);
    goTo({ name: "second-factor", strategy });
  }

  async function continueSignIn() {
    switch (signIn.status) {
      case "complete":
        return finish();
      case "needs_first_factor":
        return startFirstFactor();
      case "needs_second_factor":
      case "needs_client_trust":
        return startSecondFactor();
      case "needs_new_password":
        return goTo({ name: "new-password" });
      case "needs_protect_check":
        return fail({ code: "captcha_invalid" });
      case "needs_identifier":
        return goTo({ name: "start" });
      default:
        return goTo({ name: "unsupported" });
    }
  }

  async function startOver() {
    await signIn.reset();
    goTo({ name: "start" });
  }

  async function signInWithGoogle() {
    const { error } = await signIn.sso({
      strategy: "oauth_google",
      redirectUrl: navigation.getAbsoluteUrl(navigation.getDestination()),
      redirectCallbackUrl: navigation.getAbsoluteUrl(
        navigation.withRedirect("/sign-in/sso-callback"),
      ),
    });
    if (error) fail(error);
  }

  async function submitIdentifier(form: HTMLFormElement) {
    const { error } = await signIn.create({
      identifier: readField(form, "email").trim(),
    });
    if (error) return fail(error);
    await continueSignIn();
  }

  async function submitPassword(form: HTMLFormElement) {
    const { error } = await signIn.password({
      password: readField(form, "password"),
    });
    if (error) return fail(error);
    await continueSignIn();
  }

  function verifySecondFactor(strategy: SecondFactor, code: string) {
    switch (strategy) {
      case "totp":
        return signIn.mfa.verifyTOTP({ code });
      case "phone_code":
        return signIn.mfa.verifyPhoneCode({ code });
      case "email_code":
        return signIn.mfa.verifyEmailCode({ code });
      case "backup_code":
        return signIn.mfa.verifyBackupCode({ code });
    }
  }

  async function verifyCode(code: string) {
    if (!code) return;
    let result: { error: unknown };
    if (step.name === "email-code") {
      result = await signIn.emailCode.verifyCode({ code });
    } else if (step.name === "reset-code") {
      result = await signIn.resetPasswordEmailCode.verifyCode({ code });
    } else if (step.name === "second-factor") {
      result = await verifySecondFactor(step.strategy, code);
    } else {
      return;
    }
    if (result.error) return fail(result.error);
    await continueSignIn();
  }

  async function sendResetCode() {
    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    if (error) {
      fail(error);
      return false;
    }
    goTo({ name: "reset-code" });
    return true;
  }

  async function submitNewPassword(form: HTMLFormElement) {
    const { error } = await signIn.resetPasswordEmailCode.submitPassword({
      password: readField(form, "password"),
      signOutOfOtherSessions: true,
    });
    if (error) return fail(error);
    await continueSignIn();
  }

  const onReady = useEffectEvent(async () => {
    if (isSignedIn) {
      navigation.replace(navigation.getDestination());
      return;
    }
    if (ticket) {
      const { error } = await signIn.ticket({ ticket });
      if (error) return fail(error);
      await continueSignIn();
    } else if (isResuming) {
      await continueSignIn();
    }
  });

  useEffect(() => {
    if (!isLoaded || hasStarted.current) return;
    hasStarted.current = true;
    void onReady();
  }, [isLoaded]);

  const onEmailLinkVerified = useEffectEvent(async (cause: unknown) => {
    if (cause) return fail(cause);
    const { status } = signIn.firstFactorVerification;
    if (status === "verified") return continueSignIn();
    fail({ code: status === "expired" ? "expired" : "failed" });
  });

  const waitForEmailLink = useEffectEvent(() =>
    signIn.emailLink.waitForVerification(),
  );

  useEffect(() => {
    if (step.name !== "email-link") return;
    let isWaiting = true;
    void waitForEmailLink().then(({ error }) => {
      if (isWaiting) void onEmailLinkVerified(error);
    });
    return () => {
      isWaiting = false;
    };
  }, [step]);

  const identifierLine = (
    <>
      <span className="font-medium wrap-anywhere text-foreground">
        {identifier}
      </span>
      <TextButton isDisabled={isPending} onPress={() => run(startOver)}>
        {t("changeEmail")}
      </TextButton>
    </>
  );

  const otherMethodsButton = firstFactors.length > 1 && (
    <TextButton
      isDisabled={isPending}
      onPress={() => goTo({ name: "methods" })}
    >
      {t("otherMethods")}
    </TextButton>
  );

  if (step.name === "start") {
    return (
      <div key={step.name} className="flex flex-col gap-6">
        <AuthHeading
          title={t("signInTitle")}
          description={t("signInDescription")}
        />
        <FormAlert error={error} />
        <GoogleButton
          isDisabled={isPending}
          onPress={() => run(signInWithGoogle)}
        />
        <OrSeparator />
        <form
          noValidate
          onSubmit={onSubmit(submitIdentifier)}
          className="flex flex-col gap-4"
        >
          <EmailField defaultValue={identifier} error={error} isAutoFocused />
          <SubmitButton isPending={isPending}>{t("continue")}</SubmitButton>
        </form>
        <p className="text-center text-sm text-muted-foreground">
          {t("noAccount")}{" "}
          <Link
            href={navigation.withRedirect("/sign-up")}
            className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {t("signUpLink")}
          </Link>
        </p>
      </div>
    );
  }

  if (step.name === "password") {
    return (
      <div key={step.name} className="flex flex-col gap-6">
        <AuthHeading title={t("passwordTitle")} />
        <div className="-mt-4 flex flex-wrap items-center gap-x-2 text-sm">
          {identifierLine}
        </div>
        <FormAlert error={error} />
        <form
          noValidate
          onSubmit={onSubmit(submitPassword)}
          className="flex flex-col gap-4"
        >
          <PasswordField
            label={t("password")}
            isAutoFocused
            username={identifier}
            error={error}
            action={
              <TextButton
                isDisabled={isPending}
                onPress={() => run(sendResetCode)}
              >
                {t("forgotPassword")}
              </TextButton>
            }
          />
          <SubmitButton isPending={isPending}>{t("continue")}</SubmitButton>
        </form>
        {otherMethodsButton}
      </div>
    );
  }

  if (step.name === "methods") {
    const labels: Record<FirstFactor, string> = {
      password: t("methodPassword"),
      email_code: t("methodEmailCode"),
      email_link: t("methodEmailLink"),
    };
    return (
      <div key={step.name} className="flex flex-col gap-6">
        <AuthHeading
          title={t("methodsTitle")}
          isFocused
          description={t("methodsDescription", { email: identifier })}
        />
        <FormAlert error={error} />
        <MethodList
          isDisabled={isPending}
          methods={firstFactors.map((strategy) => ({
            key: strategy,
            label: labels[strategy],
            onPress: () => run(() => startFirstFactor(strategy)),
          }))}
        />
        <TextButton isDisabled={isPending} onPress={() => run(startOver)}>
          {t("changeEmail")}
        </TextButton>
      </div>
    );
  }

  if (step.name === "email-code" || step.name === "reset-code") {
    const isReset = step.name === "reset-code";
    return (
      <div key={step.name} className="flex flex-col gap-6">
        <AuthHeading
          title={isReset ? t("resetTitle") : t("codeTitle")}
          description={
            isReset
              ? t("resetDescription", { email: identifier })
              : t("codeDescription", { email: identifier })
          }
        />
        <FormAlert error={error} />
        <form
          noValidate
          onSubmit={onSubmit((form) =>
            verifyCode(readField(form, "code").trim()),
          )}
          className="flex flex-col gap-4"
        >
          <CodeField
            key={step.name}
            label={t("code")}
            error={error}
            isPending={isPending}
            onComplete={(code) => run(() => verifyCode(code))}
          />
          <SubmitButton isPending={isPending}>{t("continue")}</SubmitButton>
        </form>
        <ResendButton
          key={step.name}
          label={t("resend")}
          countdownLabel={(seconds) => t("resendIn", { seconds })}
          sentLabel={t("codeSent")}
          onResend={isReset ? sendResetCode : sendEmailCode}
        />
        {isReset ? (
          <TextButton
            isDisabled={isPending}
            onPress={() => goTo({ name: "password" })}
          >
            {t("back")}
          </TextButton>
        ) : (
          otherMethodsButton
        )}
      </div>
    );
  }

  if (step.name === "email-link") {
    return (
      <div key={step.name} className="flex flex-col gap-6">
        <AuthHeading
          title={t("linkTitle")}
          isFocused
          description={t("linkDescription", { email: identifier })}
        />
        <FormAlert error={error} />
        <ResendButton
          label={t("resendLink")}
          countdownLabel={(seconds) => t("resendLinkIn", { seconds })}
          sentLabel={t("linkSent")}
          onResend={sendEmailLink}
        />
        {otherMethodsButton}
      </div>
    );
  }

  if (step.name === "new-password") {
    return (
      <div key={step.name} className="flex flex-col gap-6">
        <AuthHeading
          title={t("newPasswordTitle")}
          description={t("newPasswordDescription")}
        />
        <FormAlert error={error} />
        <form
          noValidate
          onSubmit={onSubmit(submitNewPassword)}
          className="flex flex-col gap-4"
        >
          <PasswordField
            label={t("newPassword")}
            isNew
            isAutoFocused
            username={identifier}
            description={t("newPasswordHint")}
            error={error}
          />
          <SubmitButton isPending={isPending}>{t("resetSubmit")}</SubmitButton>
        </form>
      </div>
    );
  }

  if (step.name === "second-factor") {
    const isClientTrust = signIn.status === "needs_client_trust";
    const descriptions: Record<SecondFactor, string> = {
      totp: t("mfaTotp"),
      phone_code: t("mfaPhone"),
      email_code: isClientTrust ? t("clientTrustDescription") : t("mfaEmail"),
      backup_code: t("mfaBackup"),
    };
    const hasResend =
      step.strategy === "email_code" || step.strategy === "phone_code";
    return (
      <div key={step.name} className="flex flex-col gap-6">
        <AuthHeading
          title={isClientTrust ? t("clientTrustTitle") : t("mfaTitle")}
          description={descriptions[step.strategy]}
        />
        <FormAlert error={error} />
        <form
          noValidate
          onSubmit={onSubmit((form) =>
            verifyCode(readField(form, "code").trim()),
          )}
          className="flex flex-col gap-4"
        >
          {step.strategy === "backup_code" ? (
            <BackupCodeField label={t("backupCode")} error={error} />
          ) : (
            <CodeField
              key={step.strategy}
              label={t("code")}
              error={error}
              isPending={isPending}
              onComplete={(code) => run(() => verifyCode(code))}
            />
          )}
          <SubmitButton isPending={isPending}>{t("continue")}</SubmitButton>
        </form>
        {hasResend && (
          <ResendButton
            key={step.strategy}
            label={t("resend")}
            countdownLabel={(seconds) => t("resendIn", { seconds })}
            sentLabel={t("codeSent")}
            onResend={async () => {
              const { error } = await sendSecondFactorCode(step.strategy);
              if (error) {
                fail(error);
                return false;
              }
              setError(null);
              return true;
            }}
          />
        )}
        {secondFactors.length > 1 && (
          <TextButton
            isDisabled={isPending}
            onPress={() => goTo({ name: "second-factor-methods" })}
          >
            {t("otherMethods")}
          </TextButton>
        )}
        <TextButton isDisabled={isPending} onPress={() => run(startOver)}>
          {t("changeEmail")}
        </TextButton>
      </div>
    );
  }

  if (step.name === "second-factor-methods") {
    const labels: Record<SecondFactor, string> = {
      totp: t("mfaMethodTotp"),
      phone_code: t("mfaMethodPhone"),
      email_code: t("mfaMethodEmail"),
      backup_code: t("mfaMethodBackup"),
    };
    return (
      <div key={step.name} className="flex flex-col gap-6">
        <AuthHeading title={t("methodsTitle")} isFocused />
        <FormAlert error={error} />
        <MethodList
          isDisabled={isPending}
          methods={secondFactors.map((strategy) => ({
            key: strategy,
            label: labels[strategy],
            onPress: () => run(() => startSecondFactor(strategy)),
          }))}
        />
      </div>
    );
  }

  return (
    <div key={step.name} className="flex flex-col gap-6">
      <AuthHeading
        title={t("signInTitle")}
        description={t("unsupportedStep")}
        isFocused
      />
      <FormAlert error={error} />
      <TextButton isDisabled={isPending} onPress={() => run(startOver)}>
        {t("linkStartOver")}
      </TextButton>
    </div>
  );
}
