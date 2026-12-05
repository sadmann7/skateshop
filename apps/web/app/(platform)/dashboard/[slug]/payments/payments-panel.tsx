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

import { createAccountSession, refreshPaymentsStatus } from "./actions";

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
      fetchClientSecret: () => createAccountSession(slug),
    }),
  );

  async function onOnboardingExit() {
    await refreshPaymentsStatus(slug);
    router.refresh();
  }

  return (
    <ConnectComponentsProvider connectInstance={connectInstance}>
      <div className="flex flex-col gap-6">
        <ConnectNotificationBanner />
        {canAcceptPayments ? (
          <ConnectAccountManagement />
        ) : (
          <ConnectAccountOnboarding onExit={onOnboardingExit} />
        )}
      </div>
    </ConnectComponentsProvider>
  );
}
