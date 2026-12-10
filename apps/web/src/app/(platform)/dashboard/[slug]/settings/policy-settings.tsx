"use client";

import type { StorePolicy, StorePolicyStatus } from "@skateshop/db/policies";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";

import { storePageKindLabels } from "@/lib/page-form";

import {
  addStarterPolicyAction,
  type StarterPolicyState,
} from "./policy-actions";

interface PolicySettingsProps {
  slug: string;
  policies: StorePolicy[];
}

const statusCopy: Record<StorePolicyStatus, { label: string; dot: string }> = {
  published: { label: "Published", dot: "bg-success" },
  draft: { label: "Hidden draft", dot: "bg-warning" },
  missing: { label: "Missing", dot: "bg-muted-foreground" },
};

export function PolicySettings({ slug, policies }: PolicySettingsProps) {
  const [state, formAction, isPending] = useActionState(
    (previous: StarterPolicyState, formData: FormData) =>
      addStarterPolicyAction(slug, previous, formData),
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form || window.location.hash !== "#policies") return;

    const scroll = () => form.scrollIntoView({ block: "start" });
    scroll();
    form.querySelector("h2")?.focus({ preventScroll: true });

    // Sections above stream in after this one, so keep it in view until they settle.
    const observer = new ResizeObserver(scroll);
    observer.observe(document.body);
    const userEvents = ["wheel", "touchstart", "keydown", "pointerdown"];
    function stop() {
      observer.disconnect();
      for (const type of userEvents) window.removeEventListener(type, stop);
    }
    for (const type of userEvents) window.addEventListener(type, stop);
    const timeout = window.setTimeout(stop, 5000);
    return () => {
      window.clearTimeout(timeout);
      stop();
    };
  }, []);

  return (
    <form
      ref={formRef}
      id="policies"
      action={formAction}
      className="scroll-mt-6 overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="border-b border-border px-5 py-4">
        <h2
          tabIndex={-1}
          className="text-sm leading-4.5 font-medium text-foreground outline-none"
        >
          Policies
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Published policies show in your store&apos;s footer, and checkout
          links your terms, privacy and refund policies. Starter drafts are
          templates to review, not legal advice.
        </p>
      </div>

      <ul className="divide-y divide-border">
        {policies.map((policy) => {
          const label = storePageKindLabels[policy.kind];
          const copy = statusCopy[policy.status];
          const editLabel = policy.status === "draft" ? "Review" : "Edit";

          return (
            <li
              key={policy.kind}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="text-sm leading-4.5 font-medium text-foreground">
                  {label}
                </p>
                <p className="inline-flex items-center gap-1.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className={cn("size-1.5 shrink-0 rounded-full", copy.dot)}
                  />
                  {copy.label}
                  {policy.title && policy.title !== label ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{policy.title}</span>
                    </>
                  ) : null}
                </p>
              </div>
              {policy.pageId ? (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`${editLabel} ${label.toLowerCase()}`}
                  render={
                    <Link
                      href={`/dashboard/${slug}/storefront/pages/${policy.pageId}`}
                    />
                  }
                >
                  {editLabel}
                </Button>
              ) : (
                <Button
                  type="submit"
                  name="kind"
                  value={policy.kind}
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  aria-label={`Add starter draft for ${label.toLowerCase()}`}
                >
                  Add starter draft
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <p
        role="status"
        aria-live="polite"
        className={cn(
          "border-t border-border px-5 py-3 text-[0.8125rem] leading-4.5 empty:border-0 empty:p-0",
          state.error ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {state.error ??
          (state.savedAt
            ? "Added a hidden draft. Review it, then select Show to publish it."
            : null)}
      </p>
    </form>
  );
}
