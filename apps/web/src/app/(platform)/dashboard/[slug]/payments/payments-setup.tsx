"use client";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";
import { flushSync } from "react-dom";

import { PaymentsOnboardingLoader } from "./payments-onboarding-loader";

interface PaymentsSetupProps {
  slug: string;
  publishableKey: string | null;
  label: string;
  note?: string;
  secondary?: React.ReactNode;
  isInitiallyOpen?: boolean;
  ariaLabel?: string;
  labelledBy?: string;
  className?: string;
  children: React.ReactNode;
}

export function PaymentsSetup({
  slug,
  publishableKey,
  label,
  note,
  secondary,
  isInitiallyOpen = false,
  ariaLabel,
  labelledBy,
  className,
  children,
}: PaymentsSetupProps) {
  const [isOpen, setIsOpen] = React.useState(isInitiallyOpen);
  const embedRef = React.useRef<HTMLDivElement>(null);

  function onAction() {
    flushSync(() => setIsOpen(true));
    const embed = embedRef.current;
    if (!embed) return;
    const isReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    embed.scrollIntoView({
      block: "start",
      behavior: isReduced ? "auto" : "smooth",
    });
    embed.focus({ preventScroll: true });
  }

  return (
    <>
      <section
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        className={cn(
          "flex flex-col rounded-xl border border-border bg-card",
          className,
        )}
      >
        {children}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            type="button"
            className="rounded-md px-3 text-[0.8125rem]"
            aria-controls={isOpen ? "payments-onboarding" : undefined}
            onClick={onAction}
          >
            {label}
          </Button>
          {note ? (
            <p className="text-xs leading-4 text-muted-foreground">{note}</p>
          ) : null}
          {secondary}
        </div>
      </section>
      {isOpen ? (
        <div
          ref={embedRef}
          id="payments-onboarding"
          role="region"
          aria-label="Stripe setup"
          tabIndex={-1}
          className="scroll-mt-6 rounded-xl border border-border bg-card p-5 outline-none"
        >
          {publishableKey ? (
            <PaymentsOnboardingLoader
              slug={slug}
              publishableKey={publishableKey}
            />
          ) : (
            <p className="text-sm leading-5 text-muted-foreground">
              Payments aren&apos;t configured on this deployment.
            </p>
          )}
        </div>
      ) : null}
    </>
  );
}
