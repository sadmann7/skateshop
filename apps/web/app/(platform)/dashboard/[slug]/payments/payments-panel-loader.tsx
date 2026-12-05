"use client";

import type { ComponentType } from "react";

import dynamic from "next/dynamic";

import type { PaymentsPanelProps } from "./payments-panel";

export const PaymentsPanelLoader: ComponentType<PaymentsPanelProps> = dynamic(
  () => import("./payments-panel").then((mod) => mod.PaymentsPanel),
  { ssr: false },
);
