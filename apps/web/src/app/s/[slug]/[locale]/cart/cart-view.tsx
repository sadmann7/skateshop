"use client";

import { Button } from "@skateshop/ui/components/button";
import { Checkbox } from "@skateshop/ui/components/checkbox";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@skateshop/ui/components/empty";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@skateshop/ui/components/number-input";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon, ShoppingBagIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import * as React from "react";

import { useCartCount } from "@/components/cart-provider";
import { maxCartEmailLength, maxLineQuantity } from "@/lib/cart";
import {
  type CartDiscountTerms,
  type DiscountCodeError,
  getCartDiscount,
} from "@/lib/cart-discount";
import { formatPrice } from "@/lib/format";
import { withNetworkFallback } from "@/lib/store-action";

import {
  applyDiscountCode,
  checkoutCart,
  type CheckoutState,
  type DiscountCodeState,
  removeDiscountCode,
  saveCartContact,
  updateCartLine,
} from "./actions";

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

interface CartSuggestion {
  id: string;
  name: string;
  textLanguage: { lang?: string; dir?: "ltr" | "rtl" };
  href: string;
  image: { url: string; alt: string | null } | null;
  price: string;
  hasMultiplePrices: boolean;
}

interface CartViewProps {
  variant: "page" | "sheet";
  onNavigate?: () => void;
  footer?: React.ReactNode;
  slug: string;
  locale: string;
  displayLocale: string;
  currency: string;
  storeHref: string;
  hasAccent: boolean;
  canAcceptPayments: boolean;
  hasReminders: boolean;
  contact: { email: string; wantsReminder: boolean };
  hasDiscountCodes: boolean;
  discount:
    | { id: string; code: string; terms: CartDiscountTerms }
    | { id: string; code: string; error: DiscountCodeError }
    | null;
  lines: CartViewLine[];
  suggestions: CartSuggestion[];
  labels: Record<
    | "title"
    | "summary"
    | "empty"
    | "emptyHint"
    | "keepShopping"
    | "suggestions"
    | "from"
    | "quantity"
    | "decrease"
    | "increase"
    | "remove"
    | "subtotal"
    | "shipping"
    | "checkout"
    | "secure"
    | "email"
    | "emailHint"
    | "reminder"
    | "discountCode"
    | "applyCode"
    | "discount"
    | "total"
    | "discountApplied",
    string
  >;
  errors: Record<CheckoutState["error"] | "discountBusy" | "network", string>;
}

const discountCodeErrors = {
  unknown: "discountUnknown",
  expired: "discountExpired",
  usedUp: "discountUsedUp",
  minimum: "discountMinimum",
  busy: "discountBusy",
  network: "network",
} as const satisfies Record<
  NonNullable<DiscountCodeState>["error"],
  keyof CartViewProps["errors"]
>;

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
  variant,
  onNavigate,
  footer,
  slug,
  locale,
  displayLocale,
  currency,
  storeHref,
  hasAccent,
  canAcceptPayments,
  hasReminders,
  contact,
  hasDiscountCodes,
  discount,
  lines: savedLines,
  suggestions,
  labels,
  errors,
}: CartViewProps) {
  const id = React.useId();
  const [email, setEmail] = React.useState(contact.email);
  const [wantsReminder, setWantsReminder] = React.useState(
    contact.wantsReminder,
  );
  const emailRef = React.useRef<HTMLInputElement>(null);
  const [settledState, setSettledState] = React.useState<CheckoutState | null>(
    null,
  );
  const [lines, setOptimisticLines] = React.useOptimistic(
    savedLines,
    applyQuantityChange,
  );
  const { addPendingCount } = useCartCount();
  const [networkFailure, setNetworkFailure] = React.useState<{
    variantId: string | null;
  } | null>(null);
  const lastCallRef = React.useRef(0);
  const [state, checkoutAction, isCheckingOut] = React.useActionState(
    async (previous: CheckoutState | null, formData: FormData) => {
      const result = await reachServer(
        () => checkoutCart(slug, locale, previous, formData),
        null,
      );
      return result.isReached ? result.value : null;
    },
    null,
  );
  React.useEffect(() => {
    if (state?.error === "emailRequired" || state?.error === "emailInvalid") {
      emailRef.current?.focus();
    }
  }, [state]);
  const [discountState, applyCodeAction, isApplyingCode] = React.useActionState(
    (previous: DiscountCodeState, formData: FormData) => {
      lastCallRef.current += 1;
      setNetworkFailure(null);
      return withNetworkFallback(
        () => applyDiscountCode(slug, locale, previous, formData),
        { error: "network" as const, at: Date.now() },
      );
    },
    null,
  );
  const [isRemovingCode, startRemovingCode] = React.useTransition();
  const codeRef = React.useRef<HTMLInputElement>(null);
  const appliedCode = discount?.code ?? null;
  const [codeDraft, setCodeDraft] = React.useState("");
  const [lastAppliedCode, setLastAppliedCode] = React.useState(appliedCode);
  if (appliedCode !== lastAppliedCode) {
    setLastAppliedCode(appliedCode);
    if (appliedCode) setCodeDraft("");
  }
  const [settledCodeError, setSettledCodeError] =
    React.useState<DiscountCodeState>(null);
  React.useEffect(() => {
    if (discountState?.error) codeRef.current?.focus();
  }, [discountState]);
  const price = (amount: number) =>
    formatPrice(amount, currency, displayLocale);

  async function reachServer<T>(
    call: () => Promise<T>,
    variantId: string | null,
  ) {
    lastCallRef.current += 1;
    const callId = lastCallRef.current;
    setNetworkFailure(null);
    const result = await withNetworkFallback(
      async () => ({ isReached: true as const, value: await call() }),
      { isReached: false as const },
    );
    if (!result.isReached && callId === lastCallRef.current) {
      setNetworkFailure({ variantId });
    }
    return result;
  }

  function removeCode() {
    startRemovingCode(async () => {
      const result = await reachServer(
        () => removeDiscountCode(slug, locale),
        null,
      );
      if (result.isReached) {
        codeRef.current?.focus();
      }
    });
  }

  function saveContact(next: { email: string; wantsReminder: boolean }) {
    if (
      next.email === contact.email &&
      next.wantsReminder === contact.wantsReminder
    ) {
      return;
    }
    const formData = new FormData();
    formData.set("email", next.email);
    if (next.wantsReminder) formData.set("wantsReminder", "on");
    React.startTransition(async () => {
      await reachServer(() => saveCartContact(slug, locale, formData), null);
    });
  }

  function changeQuantity(line: CartViewLine, quantity: number) {
    React.startTransition(async () => {
      setOptimisticLines({ variantId: line.variantId, quantity });
      addPendingCount(quantity - line.quantity);
      await reachServer(
        () => updateCartLine(slug, locale, line.variantId, quantity),
        line.variantId,
      );
    });
  }

  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  const isOverStock = lines.some((line) => line.quantity > line.available);
  const cartDiscount =
    discount && "terms" in discount
      ? getCartDiscount(discount.terms, lines)
      : null;
  const discountAmount =
    cartDiscount && "amount" in cartDiscount ? cartDiscount.amount : null;
  const codeError =
    discountState && discountState !== settledCodeError
      ? errors[discountCodeErrors[discountState.error]]
      : null;
  const discountNote =
    discount && "error" in discount
      ? errors[discountCodeErrors[discount.error]]
      : appliedCode && discountAmount === null
        ? errors.discountMinimum
        : null;

  const isSheet = variant === "sheet";
  const [showsContactFields, setShowsContactFields] = React.useState(false);

  if (lines.length === 0) {
    const emptyCart = (
      <CartEmpty
        isSheet={isSheet}
        storeHref={storeHref}
        hasAccent={hasAccent}
        suggestions={suggestions}
        labels={labels}
        onNavigate={onNavigate}
      />
    );
    if (isSheet) return emptyCart;
    return (
      <main
        id={MAIN_CONTENT_ID}
        className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-6 bg-(--s-background) px-4 pt-6 pb-12 md:px-6 lg:gap-8 lg:px-12 lg:pt-14 lg:pb-24"
      >
        <h1 className="s-heading text-[28px]/8.5 text-(--s-foreground) lg:text-[32px]/10">
          {labels.title}
        </h1>
        {emptyCart}
      </main>
    );
  }

  const checkoutDisabled = isCheckingOut || isOverStock;
  const isEmailError =
    state?.error === "emailRequired" || state?.error === "emailInvalid";
  if (isSheet && isEmailError && !showsContactFields) {
    setShowsContactFields(true);
  }
  const emailError =
    state && isEmailError && state !== settledState
      ? errors[state.error]
      : null;

  const Root = isSheet ? "div" : "main";

  return (
    <Root
      id={isSheet ? undefined : MAIN_CONTENT_ID}
      className={
        isSheet
          ? "flex min-h-0 flex-1 flex-col"
          : "mx-auto grid w-full max-w-360 flex-1 content-start items-start gap-4 bg-(--s-background) px-4 pt-6 pb-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_23.75rem] lg:gap-x-16 lg:px-12 lg:pt-14 lg:pb-24"
      }
    >
      <div
        className={
          isSheet
            ? "min-h-0 flex-1 overflow-y-auto px-4 md:px-6"
            : "flex flex-col gap-2 lg:gap-6"
        }
      >
        {isSheet ? null : (
          <h1 className="s-heading text-[28px]/8.5 text-(--s-foreground) lg:text-[32px]/10">
            {labels.title}
          </h1>
        )}
        <ul
          className={cn(
            "flex flex-col divide-y divide-(--s-line)",
            !isSheet && "border-y border-(--s-line)",
          )}
        >
          {lines.map((line) => {
            const isLineOverStock = line.quantity > line.available;
            return (
              <li
                key={line.variantId}
                className={cn(
                  "flex items-start gap-3 py-4",
                  !isSheet && "lg:gap-5 lg:py-6",
                )}
              >
                <Link
                  href={line.href}
                  onClick={onNavigate}
                  tabIndex={-1}
                  aria-hidden="true"
                  className={cn(
                    "relative flex h-22 w-18 shrink-0 items-center justify-center overflow-hidden rounded-(--s-radius-button) bg-(--s-tile) shadow-(--s-tile-shadow-phone)",
                    !isSheet && "lg:h-30 lg:w-24 lg:rounded-(--s-radius-tile)",
                  )}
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
                    <ImageIcon className="size-6 text-(--s-soft)/40" />
                  )}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay)"
                  />
                </Link>

                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <div
                    className={cn(
                      "flex min-w-0 flex-1 flex-col gap-2.5",
                      !isSheet && "lg:flex-row lg:items-start lg:gap-5",
                    )}
                  >
                    <div
                      className={cn(
                        "flex min-w-0 flex-1 items-start justify-between gap-2",
                        !isSheet && "lg:block",
                      )}
                    >
                      <div
                        className={cn(
                          "flex min-w-0 flex-col gap-0.5",
                          !isSheet && "lg:gap-1",
                        )}
                      >
                        <Link
                          href={line.href}
                          onClick={onNavigate}
                          className={cn(
                            "rounded-(--s-radius-badge) text-sm/5 font-medium text-(--s-foreground) hover:underline focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none",
                            !isSheet && "lg:text-base/6 lg:font-normal",
                          )}
                        >
                          <bdi>{line.productName}</bdi>
                        </Link>
                        {isLineOverStock && line.stockNote ? (
                          <>
                            <span
                              className={cn(
                                "text-[13px]/4.5 text-(--s-soft)",
                                !isSheet && "lg:text-sm/5",
                              )}
                            >
                              <bdi dir="ltr">{line.variantName}</bdi>
                            </span>
                            <span
                              className={cn(
                                "text-[13px]/4.5 text-(--s-error)",
                                !isSheet && "lg:text-sm/5",
                              )}
                            >
                              {line.stockNote}
                            </span>
                          </>
                        ) : (
                          <span
                            className={cn(
                              "text-[13px]/4.5 text-(--s-soft)",
                              !isSheet && "lg:text-sm/5",
                            )}
                          >
                            <bdi dir="ltr">{line.variantName}</bdi>
                            {line.stockNote ? ` · ${line.stockNote}` : null}
                          </span>
                        )}
                      </div>

                      <span
                        className={cn(
                          "shrink-0 text-sm/5 font-medium text-(--s-foreground) tabular-nums",
                          !isSheet && "lg:hidden",
                        )}
                      >
                        <bdi dir="ltr">
                          {price(line.unitPrice * line.quantity)}
                        </bdi>
                      </span>
                    </div>

                    <div
                      className={cn(
                        "flex items-center justify-between gap-3",
                        !isSheet && "lg:shrink-0 lg:items-center lg:gap-5",
                      )}
                    >
                      <LineQuantity
                        line={line}
                        isOverStock={isLineOverStock}
                        labels={labels}
                        isCompact={isSheet}
                        onCommit={(quantity) => changeQuantity(line, quantity)}
                      />
                      <span
                        className={cn(
                          "hidden w-24 shrink-0 text-end text-base/9 text-(--s-foreground) tabular-nums rtl:w-27.5",
                          !isSheet && "lg:inline-block",
                        )}
                      >
                        <bdi dir="ltr">
                          {price(line.unitPrice * line.quantity)}
                        </bdi>
                      </span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(line, 0)}
                        className={cn(
                          "cursor-pointer rounded-(--s-radius-badge) text-[13px]/5 text-(--s-soft) underline underline-offset-4 transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none",
                          !isSheet && "lg:text-sm/9",
                        )}
                      >
                        {labels.remove}
                        <span className="sr-only">
                          {" "}
                          {line.productName}, {line.variantName}
                        </span>
                      </button>
                    </div>
                  </div>
                  {networkFailure?.variantId === line.variantId ? (
                    <p
                      role="alert"
                      className={cn(
                        "text-[13px]/4.5 text-(--s-error)",
                        !isSheet && "lg:text-sm/5",
                      )}
                    >
                      {errors.network}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <section
        aria-labelledby={`${id}-summary`}
        className={
          isSheet
            ? "flex flex-col gap-3 border-t border-(--s-line) px-4 pt-4 pb-6 md:px-6"
            : "flex flex-col gap-3 rounded-(--s-radius-tile) bg-(--s-subtle) p-4 shadow-(--s-panel-ring) lg:sticky lg:top-24 lg:gap-4 lg:p-6"
        }
      >
        <h2
          id={`${id}-summary`}
          className={cn(
            "text-[15px]/5 font-semibold text-(--s-foreground)",
            !isSheet && "lg:text-xl/7",
          )}
        >
          {labels.summary}
        </h2>
        <div
          className={cn(
            "flex items-baseline justify-between gap-4 text-sm/5",
            !isSheet && "lg:text-base/6",
          )}
        >
          <span className="text-(--s-body)">{labels.subtotal}</span>
          <span
            className={cn(
              "font-medium text-(--s-foreground) tabular-nums",
              !isSheet && "lg:font-normal",
            )}
          >
            <bdi dir="ltr">{price(subtotal)}</bdi>
          </span>
        </div>
        {appliedCode ? (
          <div className="flex flex-col gap-1">
            <div
              className={cn(
                "flex items-baseline justify-between gap-4 text-sm/5",
                !isSheet && "lg:text-base/6",
              )}
            >
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-(--s-body)">
                <span>
                  {labels.discount}{" "}
                  <bdi dir="ltr" className="font-medium text-(--s-foreground)">
                    {appliedCode}
                  </bdi>
                </span>
                <button
                  type="button"
                  onClick={removeCode}
                  disabled={isRemovingCode}
                  className={cn(
                    "cursor-pointer rounded-(--s-radius-badge) text-[13px]/5 text-(--s-soft) underline underline-offset-4 transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none disabled:cursor-default disabled:opacity-60",
                    !isSheet && "lg:text-sm/5",
                  )}
                >
                  {labels.remove}
                  <span className="sr-only"> {appliedCode}</span>
                </button>
              </span>
              {discountAmount !== null ? (
                <span
                  className={cn(
                    "shrink-0 font-medium text-(--s-foreground) tabular-nums",
                    !isSheet && "lg:font-normal",
                  )}
                >
                  <bdi dir="ltr">{price(-discountAmount)}</bdi>
                </span>
              ) : null}
            </div>
            {discountNote ? (
              <p
                className={cn(
                  "text-[13px]/4.5",
                  !isSheet && "lg:text-sm/5",
                  discount && "error" in discount
                    ? "text-(--s-error)"
                    : "text-(--s-soft)",
                )}
              >
                {discountNote}
              </p>
            ) : null}
          </div>
        ) : null}
        {discountAmount !== null ? (
          <div
            className={cn(
              "flex items-baseline justify-between gap-4 border-t border-(--s-line) pt-3 text-sm/5 font-medium text-(--s-foreground)",
              !isSheet && "lg:text-base/6",
            )}
          >
            <span>{labels.total}</span>
            <span className="tabular-nums">
              <bdi dir="ltr">{price(subtotal - discountAmount)}</bdi>
            </span>
          </div>
        ) : null}
        <p role="status" className="sr-only">
          {appliedCode ? (discountNote ?? labels.discountApplied) : ""}
        </p>
        <p
          className={cn(
            "text-[13px]/4.5 text-(--s-soft)",
            !isSheet && "lg:border-b lg:border-(--s-line) lg:pb-2 lg:text-sm/5",
          )}
        >
          {labels.shipping}
        </p>
        {canAcceptPayments && hasDiscountCodes ? (
          <form
            action={applyCodeAction}
            noValidate
            className="flex flex-col gap-1.5"
          >
            <label
              htmlFor={`${id}-code`}
              className={cn(
                "text-[13px]/5 font-medium text-(--s-foreground)",
                !isSheet && "lg:text-sm/5",
              )}
            >
              {labels.discountCode}
            </label>
            <div className="flex gap-2">
              <input
                id={`${id}-code`}
                name="discountCode"
                type="text"
                dir="ltr"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={32}
                value={codeDraft}
                aria-invalid={codeError ? true : undefined}
                aria-describedby={codeError ? `${id}-code-error` : undefined}
                ref={codeRef}
                onChange={(event) => {
                  setCodeDraft(event.target.value);
                  setSettledCodeError(discountState);
                }}
                className={cn(
                  "h-11 w-0 min-w-0 flex-1 rounded-(--s-radius-button) border-0 bg-(--s-background) px-3 text-base/6 text-(--s-foreground) uppercase transition-shadow outline-none placeholder:text-(--s-soft) focus-visible:ring-2 focus-visible:ring-(--s-ring) rtl:text-right",
                  !isSheet && "lg:h-10 lg:text-[15px]/6",
                  codeError
                    ? "shadow-[inset_0_0_0_1px_var(--s-error)]"
                    : "shadow-[inset_0_0_0_1px_var(--s-control-line)] focus-visible:shadow-[inset_0_0_0_1px_var(--s-foreground)]",
                )}
              />
              <Button
                type="submit"
                disabled={isApplyingCode || !codeDraft.trim()}
                className={cn(
                  "h-11 shrink-0 rounded-(--s-radius-button) border-0 bg-(--s-background) px-4 text-[15px]/5 font-medium text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-colors hover:bg-(--s-tile) focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid disabled:bg-(--s-background) disabled:text-(--s-disabled-foreground) disabled:opacity-100",
                  !isSheet && "lg:h-10 lg:text-base/6",
                )}
              >
                {labels.applyCode}
              </Button>
            </div>
            {codeError ? (
              <p
                id={`${id}-code-error`}
                role="alert"
                className="text-[13px]/4.5 text-(--s-error)"
              >
                {codeError}
              </p>
            ) : null}
          </form>
        ) : null}
        {canAcceptPayments ? (
          <form
            action={checkoutAction}
            noValidate
            className="flex flex-col gap-3"
          >
            <input
              type="hidden"
              name="discountCodeId"
              value={discount && discountAmount !== null ? discount.id : ""}
            />
            {isSheet && !showsContactFields ? (
              <>
                <input type="hidden" name="email" value={contact.email} />
                {contact.wantsReminder ? (
                  <input type="hidden" name="wantsReminder" value="on" />
                ) : null}
              </>
            ) : (
              <>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${id}-email`}
                    className={cn(
                      "text-[13px]/5 font-medium text-(--s-foreground)",
                      !isSheet && "lg:text-sm/5",
                    )}
                  >
                    {labels.email}
                  </label>
                  <input
                    id={`${id}-email`}
                    name="email"
                    type="email"
                    dir="ltr"
                    inputMode="email"
                    autoComplete="email"
                    spellCheck={false}
                    maxLength={maxCartEmailLength}
                    value={email}
                    aria-invalid={emailError ? true : undefined}
                    aria-describedby={`${id}-email-hint${emailError ? ` ${id}-email-error` : ""}`}
                    ref={emailRef}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setSettledState(state);
                    }}
                    onBlur={() =>
                      saveContact({ email: email.trim(), wantsReminder })
                    }
                    className={cn(
                      "h-11 w-full rounded-(--s-radius-button) border-0 bg-(--s-background) px-3 text-base/6 text-(--s-foreground) transition-shadow outline-none placeholder:text-(--s-soft) focus-visible:ring-2 focus-visible:ring-(--s-ring) rtl:text-right",
                      !isSheet && "lg:h-10 lg:text-[15px]/6",
                      emailError
                        ? "shadow-[inset_0_0_0_1px_var(--s-error)]"
                        : "shadow-[inset_0_0_0_1px_var(--s-control-line)] focus-visible:shadow-[inset_0_0_0_1px_var(--s-foreground)]",
                    )}
                  />
                  {emailError ? (
                    <p
                      id={`${id}-email-error`}
                      role="alert"
                      className="text-[13px]/4.5 text-(--s-error)"
                    >
                      {emailError}
                    </p>
                  ) : null}
                  <p
                    id={`${id}-email-hint`}
                    className="text-xs/4 text-(--s-soft)"
                  >
                    {labels.emailHint}
                  </p>
                </div>
                {hasReminders ? (
                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-2.5 text-[13px]/5 text-(--s-body)",
                      !isSheet && "lg:text-sm/5",
                    )}
                  >
                    <Checkbox
                      name="wantsReminder"
                      value="on"
                      checked={wantsReminder}
                      onCheckedChange={(checked) => {
                        const next = checked === true;
                        setWantsReminder(next);
                        if (!next && state?.error === "emailRequired") {
                          setSettledState(state);
                        }
                        saveContact({
                          email: email.trim(),
                          wantsReminder: next,
                        });
                      }}
                      className="mt-0.5 rounded-[min(var(--s-radius-badge),4px)] border-(--s-control-line) bg-(--s-background) focus-visible:ring-(--s-ring) dark:bg-(--s-background) data-checked:border-(--s-action) data-checked:bg-(--s-action) data-checked:text-(--s-action-foreground)"
                    />
                    <span className="text-pretty">{labels.reminder}</span>
                  </label>
                ) : null}
              </>
            )}
            <Button
              type="submit"
              disabled={checkoutDisabled}
              style={
                !checkoutDisabled && hasAccent
                  ? {
                      backgroundColor: "var(--store-accent)",
                      color: "var(--store-accent-foreground)",
                      boxShadow: "var(--s-accent-edge)",
                    }
                  : undefined
              }
              className={cn(
                "h-12 w-full rounded-(--s-radius-button) border-0 text-[15px]/5 font-medium transition-[background-color,opacity,filter] duration-150 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid",
                !isSheet && "lg:h-10 lg:text-base/6",
                checkoutDisabled
                  ? "bg-(--s-tile) text-(--s-disabled-foreground) opacity-100 shadow-[inset_0_0_0_1px_var(--s-line)]"
                  : hasAccent
                    ? "hover:brightness-95"
                    : "bg-(--s-action) text-(--s-action-foreground) hover:bg-(--s-action-hover)",
              )}
            >
              {labels.checkout}
            </Button>
            <p className="text-xs/4 text-(--s-soft)">{labels.secure}</p>
          </form>
        ) : (
          <p className="text-sm/5 text-(--s-body)">{errors.unavailable}</p>
        )}
        {isOverStock ? (
          <p role="alert" className="text-sm/5 text-(--s-error)">
            {errors.soldOut}
          </p>
        ) : networkFailure && networkFailure.variantId === null ? (
          <p role="alert" className="text-sm/5 text-(--s-error)">
            {errors.network}
          </p>
        ) : state && !isEmailError ? (
          <p role="alert" className="text-sm/5 text-(--s-error)">
            {errors[state.error]}
          </p>
        ) : null}
        {footer}
      </section>
    </Root>
  );
}

interface LineQuantityProps {
  line: CartViewLine;
  isOverStock: boolean;
  labels: CartViewProps["labels"];
  isCompact: boolean;
  onCommit: (quantity: number) => void;
}

function LineQuantity({
  line,
  isOverStock,
  labels,
  isCompact,
  onCommit,
}: LineQuantityProps) {
  const [draft, setDraft] = React.useState<number | null>(null);
  const committedEventRef = React.useRef<Event | null>(null);

  return (
    <NumberInput
      value={draft ?? line.quantity}
      min={1}
      max={Math.max(Math.min(line.available, maxLineQuantity), 1)}
      onValueChange={(value, details) => {
        if (
          value !== null &&
          (details.reason === "increment-press" ||
            details.reason === "decrement-press") &&
          details.event?.type === "click"
        ) {
          // Controlled NumberInput skips onValueCommit on non-pointer step clicks.
          committedEventRef.current = details.event;
          setDraft(null);
          if (value !== line.quantity) onCommit(value);
          return;
        }
        setDraft(value);
      }}
      onValueCommit={(value, details) => {
        setDraft(null);
        if (details.event && details.event === committedEventRef.current) {
          committedEventRef.current = null;
          return;
        }
        if (value !== null && value !== line.quantity) onCommit(value);
      }}
    >
      <NumberInputGroup
        className={cn(
          "h-8 rounded-(--s-radius-button) border-0 bg-(--s-background) focus-within:ring-2 focus-within:ring-(--s-ring) dark:bg-(--s-background)",
          !isCompact && "lg:h-9",
          isOverStock
            ? "shadow-[inset_0_0_0_1px_var(--s-error)]"
            : cn(
                "shadow-[inset_0_0_0_1px_var(--s-control-line)]",
                !isCompact && "lg:shadow-[inset_0_0_0_1px_var(--s-line)]",
              ),
        )}
      >
        <NumberInputDecrement
          aria-label={labels.decrease}
          className={cn(
            "h-8 w-7.5 rounded-s-(--s-radius-button) text-(--s-body) hover:text-(--s-foreground) data-disabled:text-(--s-control-line) data-disabled:opacity-100 [&_svg]:size-3.5",
            !isCompact && "lg:size-9",
          )}
        />
        <NumberInputControl
          aria-label={`${labels.quantity}, ${line.productName} ${line.variantName}`}
          className={cn(
            "w-6 text-[13px] font-medium text-(--s-foreground)",
            !isCompact && "lg:w-7 lg:text-sm lg:font-normal",
          )}
        />
        <NumberInputIncrement
          aria-label={labels.increase}
          className={cn(
            "h-8 w-7.5 rounded-e-(--s-radius-button) text-(--s-body) hover:text-(--s-foreground) data-disabled:text-(--s-control-line) data-disabled:opacity-100 [&_svg]:size-3.5",
            !isCompact && "lg:size-9",
          )}
        />
      </NumberInputGroup>
    </NumberInput>
  );
}

interface CartEmptyProps extends Pick<
  CartViewProps,
  "storeHref" | "hasAccent" | "suggestions" | "labels" | "onNavigate"
> {
  isSheet: boolean;
}

function CartEmpty({
  isSheet,
  storeHref,
  hasAccent,
  suggestions,
  labels,
  onNavigate,
}: CartEmptyProps) {
  const suggestionsId = React.useId();
  return (
    <div
      className={cn(
        "flex flex-col gap-8",
        isSheet && "min-h-0 flex-1 overflow-y-auto px-4 py-8 md:px-6",
      )}
    >
      <Empty
        className={cn(
          "gap-5 p-0",
          !isSheet &&
            "rounded-(--s-radius-tile) border border-(--s-line) px-6 py-12 lg:py-16",
        )}
      >
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className="mb-1 size-12 rounded-full bg-(--s-tile) text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-line)]"
          >
            <ShoppingBagIcon aria-hidden="true" className="size-5" />
          </EmptyMedia>
          <EmptyTitle className="s-heading text-xl/7 tracking-normal text-(--s-foreground)">
            {labels.empty}
          </EmptyTitle>
          <EmptyDescription className="text-base/6 text-(--s-body) rtl:leading-7">
            {labels.emptyHint}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link
            href={storeHref}
            onClick={onNavigate}
            style={
              hasAccent
                ? {
                    backgroundColor: "var(--store-accent)",
                    color: "var(--store-accent-foreground)",
                    boxShadow: "var(--s-accent-edge)",
                  }
                : undefined
            }
            className={cn(
              "inline-flex h-11 items-center justify-center rounded-(--s-radius-button) px-6 text-[15px]/5 font-medium transition-[background-color,filter] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid",
              hasAccent
                ? "hover:brightness-95"
                : "bg-(--s-action) text-(--s-action-foreground) hover:bg-(--s-action-hover)",
            )}
          >
            {labels.keepShopping}
          </Link>
        </EmptyContent>
      </Empty>
      {suggestions.length > 0 ? (
        <section
          aria-labelledby={suggestionsId}
          className="flex flex-col gap-3.5"
        >
          <h2
            id={suggestionsId}
            className="s-heading text-lg/6 text-(--s-foreground)"
          >
            {labels.suggestions}
          </h2>
          <ul
            className={cn(
              "grid grid-cols-2 gap-3",
              !isSheet && "md:grid-cols-4 md:gap-6",
            )}
          >
            {suggestions.map((product) => (
              <li key={product.id}>
                <Link
                  href={product.href}
                  onClick={onNavigate}
                  className="group flex h-full flex-col gap-2.5 rounded-(--s-radius-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-4 focus-visible:ring-offset-(--s-background) focus-visible:outline-none"
                >
                  <div className="relative flex aspect-4/5 items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile)">
                    {product.image ? (
                      <Image
                        src={product.image.url}
                        alt=""
                        fill
                        sizes={
                          isSheet
                            ? "(min-width: 640px) 200px, 50vw"
                            : "(min-width: 768px) 25vw, 50vw"
                        }
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <ImageIcon
                        aria-hidden="true"
                        className="size-8 text-(--s-soft)/35"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay)"
                    />
                  </div>
                  <div className="flex flex-col gap-0.5 text-sm/5">
                    <span
                      {...product.textLanguage}
                      className="truncate text-(--s-foreground)"
                    >
                      {product.name}
                    </span>
                    <span className="inline-flex flex-wrap items-baseline gap-1 text-(--s-soft) tabular-nums">
                      {product.hasMultiplePrices ? (
                        <span>{labels.from}</span>
                      ) : null}
                      <bdi dir="ltr">{product.price}</bdi>
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
