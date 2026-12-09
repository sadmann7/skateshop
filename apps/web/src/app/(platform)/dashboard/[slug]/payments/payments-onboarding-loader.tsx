"use client";

import type { ComponentType } from "react";

import dynamic from "next/dynamic";

import type { PaymentsOnboardingProps } from "./payments-onboarding";

import { OnboardingPlaceholder } from "./onboarding-placeholder";

export const PaymentsOnboardingLoader: ComponentType<PaymentsOnboardingProps> =
  dynamic(
    () => import("./payments-onboarding").then((mod) => mod.PaymentsOnboarding),
    {
      ssr: false,
      loading: () => <OnboardingPlaceholder />,
    },
  );
