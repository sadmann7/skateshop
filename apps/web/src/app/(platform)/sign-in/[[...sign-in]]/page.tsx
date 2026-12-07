import type { Metadata } from "next";

import { SignIn } from "@clerk/nextjs";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import Link from "next/link";
import { Suspense } from "react";

import { LogoMark } from "@/components/logo-mark";
import { clerkAppearance } from "@/lib/clerk-appearance";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-14 items-center px-4 sm:h-16 sm:px-10">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-sm text-[0.9375rem] font-semibold tracking-[-0.02em] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:gap-2.5 sm:text-base"
        >
          <LogoMark className="size-5 sm:size-5.5" />
          skateshop
        </Link>
      </header>
      <main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 items-start justify-center px-4 pt-8 pb-16 sm:items-center sm:p-6 sm:pb-16"
      >
        <Suspense>
          <SignIn
            withSignUp
            appearance={clerkAppearance}
            fallbackRedirectUrl="/dashboard"
            signUpFallbackRedirectUrl="/dashboard/new"
          />
        </Suspense>
      </main>
    </div>
  );
}
