import type { Metadata } from "next";

import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { EmailLinkVerification } from "@/components/auth/email-link-verification";
import { SignInForm } from "@/components/auth/sign-in-form";
import { SsoCallback } from "@/components/auth/sso-callback";
import { signInPath, signUpPath, withSearchParams } from "@/lib/auth-redirect";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage(
  props: PageProps<"/sign-in/[[...sign-in]]">,
) {
  return (
    <AuthShell>
      <Suspense>
        <SignInStep {...props} />
      </Suspense>
    </AuthShell>
  );
}

async function SignInStep({
  params,
  searchParams,
}: PageProps<"/sign-in/[[...sign-in]]">) {
  const { "sign-in": steps = [] } = await params;
  const [step] = steps;

  if (step === undefined) return <SignInForm isResuming={false} />;
  if (step === "continue" && steps.length === 1) {
    return <SignInForm isResuming />;
  }
  if (step === "sso-callback") return <SsoCallback />;
  if (step === "verify") return <EmailLinkVerification />;

  const query = await searchParams;
  redirect(
    withSearchParams(step === "create" ? signUpPath : signInPath, query),
  );
}
