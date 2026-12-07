"use client";

import type { ComponentType } from "react";

import dynamic from "next/dynamic";

import type { PaymentsOnboardingProps } from "./payments-onboarding";

import { Skeleton } from "../skeleton";

export const PaymentsOnboardingLoader: ComponentType<PaymentsOnboardingProps> =
  dynamic(
    () => import("./payments-onboarding").then((mod) => mod.PaymentsOnboarding),
    {
      ssr: false,
      loading: () => <Skeleton className="min-h-68 rounded-lg lg:min-h-52" />,
    },
  );
