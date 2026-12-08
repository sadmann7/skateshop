"use client";

import { loadConnectAndInitialize } from "@stripe/connect-js";
import {
  ConnectAccountOnboarding,
  ConnectComponentsProvider,
} from "@stripe/react-connect-js";
import { useRouter } from "next/navigation";
import * as React from "react";

import {
  connectFonts,
  getConnectAppearance,
  readConnectTokens,
} from "@/lib/connect-appearance";

import { refreshPaymentsStatus } from "./actions";
import { OnboardingPlaceholder } from "./onboarding-placeholder";

async function fetchClientSecret(slug: string) {
  const response = await fetch(
    `/dashboard/${encodeURIComponent(slug)}/payments/session`,
    { method: "POST" },
  );
  if (!response.ok) throw new Error("Could not start a Stripe session.");
  const { clientSecret } = (await response.json()) as { clientSecret: string };
  return clientSecret;
}

function readAppearance() {
  return getConnectAppearance(readConnectTokens(document.body));
}

export interface PaymentsOnboardingProps {
  slug: string;
  publishableKey: string;
}

export function PaymentsOnboarding({
  slug,
  publishableKey,
}: PaymentsOnboardingProps) {
  const router = useRouter();
  const [connectInstance] = React.useState(() =>
    loadConnectAndInitialize({
      publishableKey,
      fetchClientSecret: () => fetchClientSecret(slug),
      appearance: readAppearance(),
      fonts: connectFonts,
    }),
  );
  const [isShown, setIsShown] = React.useState(false);
  const [hasLoadError, setHasLoadError] = React.useState(false);

  React.useEffect(() => {
    const observer = new MutationObserver(() => {
      connectInstance.update({ appearance: readAppearance() });
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, [connectInstance]);

  async function onExit() {
    await refreshPaymentsStatus(slug);
    router.refresh();
  }

  if (hasLoadError) {
    return (
      <p role="alert" className="text-sm leading-5 text-destructive">
        Stripe couldn't load the setup form. Reload the page to try again.
      </p>
    );
  }

  return (
    <div className="relative min-h-68 lg:min-h-52">
      {isShown ? null : <OnboardingPlaceholder className="absolute inset-0" />}
      <ConnectComponentsProvider connectInstance={connectInstance}>
        <ConnectAccountOnboarding
          onExit={onExit}
          onLoaderStart={() => setIsShown(true)}
          onLoadError={() => setHasLoadError(true)}
        />
      </ConnectComponentsProvider>
    </div>
  );
}
