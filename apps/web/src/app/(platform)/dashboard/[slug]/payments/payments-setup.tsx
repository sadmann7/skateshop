"use client";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";
import { flushSync } from "react-dom";

import { PaymentsOnboardingLoader } from "./payments-onboarding-loader";

interface PaymentsSetupProps {
  slug: string;
  publishableKey: string | null;
  label?: string;
  note?: string;
  secondary?: React.ReactNode;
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
  ariaLabel,
  labelledBy,
  className,
  children,
}: PaymentsSetupProps) {
  const [isOpen, setIsOpen] = React.useState(!label);
  const embedRef = React.useRef<HTMLDivElement>(null);

  function onAction() {
    flushSync(() => setIsOpen(true));
    const embed = embedRef.current;
    if (!embed) return;
    const isReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    embed.scrollIntoView({
      block: "nearest",
      behavior: isReduced ? "auto" : "smooth",
    });
    embed.focus({ preventScroll: true });
  }

  return (
    <section
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      className={cn(
        "flex flex-col rounded-xl border border-border bg-card",
        className,
      )}
    >
      {children}
      {isOpen && !note && !secondary ? null : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {isOpen ? null : (
            <Button
              type="button"
              className="rounded-md px-3 text-[0.8125rem]"
              onClick={onAction}
            >
              {label}
            </Button>
          )}
          {note ? (
            <p className="text-xs leading-4 text-muted-foreground">{note}</p>
          ) : null}
          {secondary}
        </div>
      )}
      {isOpen ? (
        <div
          ref={embedRef}
          id="payments-onboarding"
          role="region"
          aria-label="Stripe setup"
          tabIndex={-1}
          className="flex scroll-mt-6 flex-col gap-4 rounded-sm border-t border-border pt-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-4 focus-visible:ring-offset-card"
        >
          {publishableKey ? (
            <>
              <p className="text-[0.8125rem] leading-5 text-muted-foreground">
                Stripe asks for your ID and bank details in its own window. If
                you close it before the end, start it again here; Stripe keeps
                what you&apos;ve entered.
              </p>
              <PaymentsOnboardingLoader
                slug={slug}
                publishableKey={publishableKey}
              />
            </>
          ) : (
            <p className="text-sm leading-5 text-muted-foreground">
              Payments aren&apos;t configured on this deployment.
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
}
