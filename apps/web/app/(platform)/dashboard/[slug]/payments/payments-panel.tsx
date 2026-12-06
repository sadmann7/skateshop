"use client";

import { loadConnectAndInitialize } from "@stripe/connect-js";
import {
  ConnectAccountManagement,
  ConnectAccountOnboarding,
  ConnectComponentsProvider,
  ConnectNotificationBanner,
} from "@stripe/react-connect-js";
import { useRouter } from "next/navigation";
import * as React from "react";

import { refreshPaymentsStatus } from "./actions";

async function fetchClientSecret(slug: string) {
  const response = await fetch(
    `/dashboard/${encodeURIComponent(slug)}/payments/session`,
    { method: "POST" },
  );
  if (!response.ok) throw new Error("Could not start a Stripe session.");
  const { clientSecret } = (await response.json()) as { clientSecret: string };
  return clientSecret;
}

export interface PaymentsPanelProps {
  slug: string;
  publishableKey: string;
  canAcceptPayments: boolean;
}

export function PaymentsPanel({
  slug,
  publishableKey,
  canAcceptPayments,
}: PaymentsPanelProps) {
  const router = useRouter();
  const [connectInstance] = React.useState(() =>
    loadConnectAndInitialize({
      publishableKey,
      fetchClientSecret: () => fetchClientSecret(slug),
    }),
  );

  const [hasLoadError, setHasLoadError] = React.useState(false);

  function onLoadError() {
    setHasLoadError(true);
  }

  async function onOnboardingExit() {
    await refreshPaymentsStatus(slug);
    router.refresh();
  }

  if (hasLoadError) {
    return (
      <p role="alert" className="text-destructive">
        Stripe couldn't load your payment settings. Try again in a moment.
      </p>
    );
  }

  return (
    <ConnectComponentsProvider connectInstance={connectInstance}>
      <div className="flex flex-col gap-6">
        <ConnectNotificationBanner />
        {canAcceptPayments ? (
          <ConnectAccountManagement onLoadError={onLoadError} />
        ) : (
          <ConnectAccountOnboarding
            onExit={onOnboardingExit}
            onLoadError={onLoadError}
          />
        )}
      </div>
    </ConnectComponentsProvider>
  );
}
