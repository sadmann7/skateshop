import type { Metadata } from "next";

import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { SsoCallback } from "@/components/auth/sso-callback";
import { signUpPath, withSearchParams } from "@/lib/auth-redirect";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage(
  props: PageProps<"/sign-up/[[...sign-up]]">,
) {
  return (
    <AuthShell>
      <Suspense>
        <SignUpStep {...props} />
      </Suspense>
    </AuthShell>
  );
}

async function SignUpStep({
  params,
  searchParams,
}: PageProps<"/sign-up/[[...sign-up]]">) {
  const { "sign-up": steps = [] } = await params;
  const [step] = steps;

  if (step === undefined) return <SignUpForm isResuming={false} />;
  if (step === "continue" && steps.length === 1) {
    return <SignUpForm isResuming />;
  }
  if (step === "sso-callback") return <SsoCallback />;

  redirect(withSearchParams(signUpPath, await searchParams));
}
