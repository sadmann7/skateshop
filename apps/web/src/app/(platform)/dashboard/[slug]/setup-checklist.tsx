import type { MemberStore } from "@skateshop/db/dashboard";
import type { StorePolicy } from "@skateshop/db/policies";

import { canStoreRole } from "@skateshop/db/store-roles";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon, CheckIcon } from "lucide-react";
import Link from "next/link";

import { StoreTile } from "@/components/store-tile";
import { storePageKindLabels } from "@/lib/page-form";
import { paymentCopy } from "@/lib/payment-copy";
import { isStripeLiveMode } from "@/lib/stripe";

import { SetupProgress } from "./setup-progress";

interface SetupChecklistProps {
  store: MemberStore;
  policies: StorePolicy[];
  storeUrl: string;
  storeHost: string;
  productCount: number;
  activeProductCount: number;
}

const numberWords = ["Zero", "One", "Two", "Three", "Four"];

const policyList = new Intl.ListFormat("en", { type: "conjunction" });

function getPoliciesCopy(policies: StorePolicy[]) {
  const unpublished = policies.filter(
    (policy) => policy.status !== "published",
  );
  if (unpublished.every((policy) => policy.status === "draft")) {
    return "Starter drafts are ready. Review them, then publish them so buyers and Stripe can find them.";
  }
  const labels = unpublished.map((policy) =>
    storePageKindLabels[policy.kind].toLowerCase(),
  );
  return `Still to publish: your ${policyList.format(labels)}. Buyers and Stripe look for them.`;
}

function getStripeRequirementsCopy(country: string) {
  if (country === "ae" && isStripeLiveMode()) {
    return "About 5 minutes. You'll need an Emirates ID or passport and a UAE bank account.";
  }
  return paymentCopy.setupStep;
}

export function SetupChecklist({
  store,
  policies,
  storeUrl,
  storeHost,
  productCount,
  activeProductCount,
}: SetupChecklistProps) {
  const hasActiveProduct = activeProductCount > 0;
  const steps = [
    {
      id: "store",
      title: "Name the store and pick a subdomain",
      isDone: true,
      description: null,
      action: null,
    },
    {
      id: "product",
      title: "Add your first product",
      isDone: hasActiveProduct,
      description:
        productCount > 0
          ? "You have a draft product. Publish it so shoppers can buy it."
          : "Give it a name, a price and its sizes. Photos are optional.",
      action:
        productCount > 0
          ? {
              label: "View products",
              href: `/dashboard/${store.slug}/products`,
            }
          : {
              label: "Add product",
              href: `/dashboard/${store.slug}/products/new`,
            },
    },
    {
      id: "payments",
      title: "Set up payments with Stripe",
      isDone: store.canAcceptPayments,
      description: canStoreRole(store.role, "payments")
        ? getStripeRequirementsCopy(store.country)
        : "Only the store's owner can connect Stripe, since payouts go to their bank account.",
      action: canStoreRole(store.role, "payments")
        ? {
            label: "Set up payments",
            href: `/dashboard/${store.slug}/payments`,
          }
        : null,
    },
    {
      id: "policies",
      title: "Publish your store policies",
      isDone: policies.every((policy) => policy.status === "published"),
      description: getPoliciesCopy(policies),
      action: {
        label: "Review policies",
        href: `/dashboard/${store.slug}/settings/checkout#policies`,
      },
    },
  ];
  const stepCountWord =
    numberWords[steps.length]?.toLowerCase() ?? steps.length;

  const doneCount = steps.filter((step) => step.isDone).length;
  const firstPendingIndex = steps.findIndex((step) => !step.isDone);
  const isReady = doneCount === steps.length;

  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl leading-7.5 font-semibold tracking-tight text-foreground">
          {isReady
            ? `${store.name} is ready to sell`
            : `Get ${store.name} ready to sell`}
        </h1>
        <p className="text-sm leading-5 text-muted-foreground">
          {isReady ? (
            <>
              All {stepCountWord} steps done. Shoppers can buy at{" "}
              <span dir="ltr" className="font-mono text-foreground">
                {storeHost}
              </span>
              .
            </>
          ) : !store.canAcceptPayments ? (
            <>
              {numberWords[doneCount] ?? doneCount} of {stepCountWord} done. The
              store goes live at{" "}
              <span dir="ltr" className="font-mono text-foreground">
                {storeHost}
              </span>{" "}
              once payments are on.
            </>
          ) : hasActiveProduct ? (
            <>
              {numberWords[doneCount] ?? doneCount} of {stepCountWord} done.
              Shoppers can buy at{" "}
              <span dir="ltr" className="font-mono text-foreground">
                {storeHost}
              </span>
              . Publish your policies so they know your terms.
            </>
          ) : (
            <>
              {numberWords[doneCount] ?? doneCount} of {stepCountWord} done.
              Publish a product so shoppers can buy at{" "}
              <span dir="ltr" className="font-mono text-foreground">
                {storeHost}
              </span>
              .
            </>
          )}
        </p>
      </div>

      <div className="flex flex-col items-start gap-8 lg:flex-row lg:gap-10">
        <div className="flex w-full max-w-150 flex-1 flex-col gap-5">
          <SetupProgress
            value={doneCount}
            stepIds={steps.map((step) => step.id)}
          />

          <ol className="flex flex-col border-b border-border">
            {steps.map((step, index) => {
              const isCurrent = index === firstPendingIndex;

              return (
                <li
                  key={step.id}
                  className="flex items-start gap-3 border-t border-border py-3.5"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                      step.isDone
                        ? "bg-foreground text-background"
                        : isCurrent
                          ? "border-[1.5px] border-foreground"
                          : "border-[1.5px] border-border",
                    )}
                  >
                    {step.isDone ? (
                      <CheckIcon className="size-3 stroke-[2.5]" />
                    ) : null}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span
                      className={cn(
                        "text-sm leading-4.5",
                        step.isDone
                          ? "text-muted-foreground line-through"
                          : isCurrent
                            ? "font-medium text-foreground"
                            : "text-foreground",
                      )}
                    >
                      {step.title}
                    </span>
                    {!step.isDone && step.description ? (
                      <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
                        {step.description}
                      </p>
                    ) : null}
                    {!step.isDone && step.action ? (
                      <div className="pt-2">
                        <Button
                          size="sm"
                          variant={isCurrent ? "default" : "outline"}
                          render={<Link href={step.action.href} />}
                        >
                          {step.action.label}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <aside className="flex w-full flex-col gap-2.5 lg:w-75 lg:shrink-0">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm leading-4.5 font-semibold text-foreground">
              Your store today
            </h2>
            <a
              href={storeUrl}
              className="inline-flex items-center gap-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground underline underline-offset-3 transition-colors hover:text-foreground"
            >
              Preview
              <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
            </a>
          </div>
          <div className="overflow-hidden rounded-[14px] border border-border bg-card">
            <div className="flex h-12 items-center gap-2 border-b border-border px-3.5">
              <StoreTile store={store} size="sm" />
              <span className="truncate text-sm font-bold tracking-[-0.02em] text-foreground">
                {store.name}
              </span>
            </div>
            <div className="relative flex h-40 flex-col justify-end overflow-hidden bg-neutral-900 p-4 text-neutral-50 dark:bg-neutral-950">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-e-6 -top-2 h-5 w-36 -rotate-18 rounded-full bg-white/15"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-e-4 top-14 h-2.5 w-24 rounded-full bg-white/12"
              />
              <p
                dir="auto"
                className="relative line-clamp-2 text-2xl leading-7 font-extrabold tracking-[-0.03em]"
              >
                {store.description?.trim() || store.name}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 p-3.5">
              <div
                aria-hidden="true"
                className="flex h-24 items-center justify-center rounded-lg bg-muted"
              >
                <span className="h-4.5 w-7.5 rounded-md bg-coping" />
              </div>
              <div
                aria-hidden="true"
                className="flex h-24 items-center justify-center rounded-lg bg-muted"
              >
                <span className="h-11 w-2 rounded-full bg-foreground" />
              </div>
            </div>
            <div className="px-3.5 pb-3.5">
              <div
                className={cn(
                  "flex h-9 items-center justify-center rounded-lg text-[0.8125rem] leading-4 font-semibold",
                  store.canAcceptPayments
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {store.canAcceptPayments
                  ? "Taking orders"
                  : "Not taking orders yet"}
              </div>
            </div>
          </div>
          <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
            {store.canAcceptPayments
              ? "Shoppers can browse and check out through your Stripe account."
              : "Shoppers can browse now. The Buy button says the store isn't taking orders until payments are on."}
          </p>
        </aside>
      </div>
    </Main>
  );
}
