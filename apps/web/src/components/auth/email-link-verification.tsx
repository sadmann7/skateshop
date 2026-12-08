"use client";

import { useClerk } from "@clerk/nextjs";
import { buttonVariants } from "@skateshop/ui/components/button";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { type AuthError, getAuthError } from "@/lib/auth-errors";
import { signInDestination } from "@/lib/auth-redirect";

import { AuthHeading, FormAlert } from "./auth-fields";
import { useAuthMessages } from "./auth-messages";
import { useAuthNavigation } from "./use-auth-navigation";

type Status = "verifying" | "verified" | "failed";

export function EmailLinkVerification() {
  const t = useAuthMessages();
  const clerk = useClerk();
  const navigation = useAuthNavigation(signInDestination);
  const [status, setStatus] = useState<Status>("verifying");
  const [error, setError] = useState<AuthError | null>(null);
  const hasStarted = useRef(false);

  const verify = useEffectEvent(async () => {
    try {
      await clerk.handleEmailLinkVerification(
        {
          redirectUrlComplete: navigation.getDestination(),
          redirectUrl: navigation.withRedirect("/sign-in/continue"),
          onVerifiedOnOtherDevice: () => setStatus("verified"),
        },
        async (to) => navigation.replace(to),
      );
    } catch (error_) {
      setError(getAuthError(error_));
      setStatus("failed");
    }
  });

  useEffect(() => {
    if (!clerk.loaded || hasStarted.current) return;
    hasStarted.current = true;
    void verify();
  }, [clerk.loaded]);

  if (status === "verified") {
    return (
      <AuthHeading
        title={t("linkVerifiedTitle")}
        description={t("linkVerifiedDescription")}
      />
    );
  }

  if (status === "failed") {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading title={t("linkErrorTitle")} />
        <FormAlert error={error} />
        <Link
          href={navigation.withRedirect("/sign-in")}
          className={buttonVariants({ size: "lg", className: "w-full" })}
        >
          {t("linkStartOver")}
        </Link>
      </div>
    );
  }

  return <AuthHeading title={t("signingIn")} />;
}
