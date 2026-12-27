"use client";

import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import Link from "next/link";
import * as React from "react";

import { withNetworkFallback } from "@/lib/store-action";

import { stopCartReminders } from "../../actions";

interface StopRemindersProps {
  slug: string;
  locale: string;
  token: string;
  storeHref: string;
  labels: Record<
    | "title"
    | "intro"
    | "action"
    | "done"
    | "doneIntro"
    | "invalid"
    | "keepShopping"
    | "network",
    string
  >;
}

const stopRemindersMainClassName =
  "mx-auto flex w-full max-w-140 flex-1 flex-col gap-6 bg-(--s-background) px-4 pt-10 pb-12 lg:max-w-164 lg:px-12 lg:pt-20 lg:pb-30";

export function StopRemindersSkeleton() {
  return (
    <Main
      id={MAIN_CONTENT_ID}
      aria-busy="true"
      className={stopRemindersMainClassName}
    >
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-8.5 w-60 rounded-(--s-radius-badge) lg:h-10 lg:w-72" />
        <div className="flex flex-col gap-1.5 py-0.5 lg:gap-2 rtl:lg:gap-3">
          <Skeleton className="h-4.5 w-full rounded-(--s-radius-badge) lg:h-5" />
          <Skeleton className="h-4.5 w-2/5 rounded-(--s-radius-badge) lg:h-5" />
        </div>
      </div>
      <Skeleton
        aria-hidden="true"
        className="h-11 w-32 rounded-(--s-radius-button) lg:h-10"
      />
    </Main>
  );
}

export function StopReminders({
  slug,
  locale,
  token,
  storeHref,
  labels,
}: StopRemindersProps) {
  const [state, stopAction, isStopping] = React.useActionState(
    () =>
      withNetworkFallback(() => stopCartReminders(slug, locale, token), {
        status: "network" as const,
      }),
    null,
  );
  const isDone = state?.status === "done";
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (state) headingRef.current?.focus();
  }, [state]);

  return (
    <Main id={MAIN_CONTENT_ID} className={stopRemindersMainClassName}>
      <div className="flex flex-col gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="s-heading text-[28px]/8.5 text-balance text-(--s-foreground) outline-none lg:text-[32px]/10"
        >
          {isDone ? labels.done : labels.title}
        </h1>
        <p
          role="status"
          className="text-[15px]/5.5 text-pretty text-(--s-body) lg:text-base/6 rtl:lg:leading-7"
        >
          {isDone
            ? labels.doneIntro
            : state?.status === "invalid"
              ? labels.invalid
              : state?.status === "network"
                ? labels.network
                : labels.intro}
        </p>
      </div>
      {state && state.status !== "network" ? (
        <Link
          href={storeHref}
          className="self-start text-sm/5 text-(--s-foreground) underline underline-offset-4 transition-colors hover:text-(--s-body)"
        >
          {labels.keepShopping}
        </Link>
      ) : (
        <form action={stopAction}>
          <Button
            type="submit"
            disabled={isStopping}
            className="h-11 rounded-(--s-radius-button) border-0 bg-(--s-action) px-5 text-[15px]/5 font-medium text-(--s-action-foreground) hover:bg-(--s-action-hover) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-background) lg:h-10 forced-colors:border"
          >
            {labels.action}
          </Button>
        </form>
      )}
    </Main>
  );
}
