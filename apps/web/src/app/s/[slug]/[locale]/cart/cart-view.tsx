"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@skateshop/ui/components/number-input";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import * as React from "react";

import { useCartCount } from "@/components/cart-provider";
import { maxLineQuantity } from "@/lib/cart";
import { formatPrice } from "@/lib/format";

import { checkoutCart, type CheckoutState, updateCartLine } from "./actions";

interface CartViewLine {
  variantId: string;
  productName: string;
  variantName: string;
  href: string;
  image: { url: string; alt: string | null } | null;
  unitPrice: number;
  available: number;
  stockNote: string | null;
  quantity: number;
}

interface CartViewProps {
  slug: string;
  locale: string;
  displayLocale: string;
  currency: string;
  storeHref: string;
  canAcceptPayments: boolean;
  lines: CartViewLine[];
  labels: Record<
    | "title"
    | "empty"
    | "keepShopping"
    | "quantity"
    | "decrease"
    | "increase"
    | "remove"
    | "subtotal"
    | "shipping"
    | "checkout"
    | "secure",
    string
  >;
  errors: Record<CheckoutState["error"], string>;
}

interface QuantityChange {
  variantId: string;
  quantity: number;
}

function applyQuantityChange(lines: CartViewLine[], change: QuantityChange) {
  if (change.quantity === 0) {
    return lines.filter((line) => line.variantId !== change.variantId);
  }
  return lines.map((line) =>
    line.variantId === change.variantId
      ? { ...line, quantity: change.quantity }
      : line,
  );
}

export function CartView({
  slug,
  locale,
  displayLocale,
  currency,
  storeHref,
  canAcceptPayments,
  lines: savedLines,
  labels,
  errors,
}: CartViewProps) {
  const [lines, setOptimisticLines] = React.useOptimistic(
    savedLines,
    applyQuantityChange,
  );
  const { addPendingCount } = useCartCount();
  const [state, checkoutAction, isCheckingOut] = React.useActionState(
    checkoutCart.bind(null, slug, locale),
    null,
  );
  const price = (amount: number) =>
    formatPrice(amount, currency, displayLocale);

  function changeQuantity(line: CartViewLine, quantity: number) {
    React.startTransition(async () => {
      setOptimisticLines({ variantId: line.variantId, quantity });
      addPendingCount(quantity - line.quantity);
      await updateCartLine(slug, locale, line.variantId, quantity);
    });
  }

  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  const isOverStock = lines.some((line) => line.quantity > line.available);

  if (lines.length === 0) {
    return (
      <main
        id={MAIN_CONTENT_ID}
        className="mx-auto flex w-full max-w-2xl scroll-mt-24 flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16"
      >
        <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.02em] text-balance font-stretch-expanded sm:text-4xl">
          {labels.title}
        </h1>
        <p className="text-lg text-muted-foreground">{labels.empty}</p>
        <Link
          href={storeHref}
          className="self-start text-sm font-medium underline underline-offset-4"
        >
          {labels.keepShopping}
        </Link>
      </main>
    );
  }

  return (
    <main
      id={MAIN_CONTENT_ID}
      className="mx-auto grid w-full max-w-6xl scroll-mt-24 items-start gap-8 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-x-16"
    >
      <div className="flex flex-col gap-6">
        <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.02em] text-balance font-stretch-expanded sm:text-4xl">
          {labels.title}
        </h1>
        <ul className="flex flex-col divide-y border-y">
          {lines.map((line) => (
            <li key={line.variantId} className="flex gap-4 py-5">
              <Link
                href={line.href}
                tabIndex={-1}
                aria-hidden="true"
                className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted sm:size-24"
              >
                {line.image ? (
                  <Image
                    src={line.image.url}
                    alt=""
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                ) : (
                  <ImageIcon className="size-6 text-muted-foreground/40" />
                )}
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-col">
                    <Link
                      href={line.href}
                      className="rounded-sm font-semibold hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <bdi>{line.productName}</bdi>
                    </Link>
                    <bdi className="text-sm text-muted-foreground">
                      {line.variantName}
                    </bdi>
                    {line.stockNote ? (
                      <span
                        className={
                          line.quantity > line.available
                            ? "text-sm font-medium text-destructive"
                            : "text-sm text-muted-foreground"
                        }
                      >
                        {line.stockNote}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-medium tabular-nums">
                    {price(line.unitPrice * line.quantity)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <LineQuantity
                    line={line}
                    labels={labels}
                    onCommit={(quantity) => changeQuantity(line, quantity)}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => changeQuantity(line, 0)}
                    className="-me-3 text-muted-foreground"
                  >
                    {labels.remove}
                    <span className="sr-only">
                      {" "}
                      {line.productName}, {line.variantName}
                    </span>
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <section
        aria-labelledby="cart-summary"
        className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:p-6 lg:sticky lg:top-24"
      >
        <div className="flex items-baseline justify-between gap-4 text-lg font-bold">
          <h2 id="cart-summary">{labels.subtotal}</h2>
          <span className="tabular-nums">{price(subtotal)}</span>
        </div>
        <p className="text-sm text-muted-foreground">{labels.shipping}</p>
        {canAcceptPayments ? (
          <form action={checkoutAction} className="flex flex-col gap-3">
            <Button
              type="submit"
              size="lg"
              disabled={isCheckingOut || isOverStock}
            >
              {labels.checkout}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              {labels.secure}
            </p>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">{errors.unavailable}</p>
        )}
        {state ? (
          <p role="alert" className="text-sm text-destructive">
            {errors[state.error]}
          </p>
        ) : null}
      </section>
    </main>
  );
}

interface LineQuantityProps {
  line: CartViewLine;
  labels: CartViewProps["labels"];
  onCommit: (quantity: number) => void;
}

function LineQuantity({ line, labels, onCommit }: LineQuantityProps) {
  const [draft, setDraft] = React.useState<number | null>(null);

  return (
    <NumberInput
      value={draft ?? line.quantity}
      min={1}
      max={Math.max(Math.min(line.available, maxLineQuantity), 1)}
      onValueChange={(value) => setDraft(value)}
      onValueCommit={(value) => {
        setDraft(null);
        if (value !== null && value !== line.quantity) onCommit(value);
      }}
    >
      <NumberInputGroup>
        <NumberInputDecrement aria-label={labels.decrease} />
        <NumberInputControl
          aria-label={`${labels.quantity}, ${line.productName} ${line.variantName}`}
        />
        <NumberInputIncrement aria-label={labels.increase} />
      </NumberInputGroup>
    </NumberInput>
  );
}
