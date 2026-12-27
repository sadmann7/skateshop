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
import { Main } from "@skateshop/ui/components/main";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { ShoppingBagIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { useCartCount } from "@/components/cart-provider";
import {
  type CartDiscountTerms,
  type DiscountCodeError,
  getCartDiscount,
  getGiftCardAmount,
  type GiftCardError,
} from "@/lib/cart-discount";
import { maxCartEmailLength } from "@/lib/cart-limits";
import { formatPrice, isolate } from "@/lib/format";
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
import { CartAddressFields, type CartAddressStep } from "./cart-address-fields";
import { cartLayout } from "./cart-layout";
import { CartLine, type CartViewLine } from "./cart-line";
import { useLineRemovalFocus } from "./use-line-removal-focus";

interface CartViewProps {
  variant: "page" | "sheet";
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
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
  lineQuantityLimit: number;
  contact: { email: string; wantsReminder: boolean };
  hasDiscountCodes: boolean;
  discount:
    | { id: string; code: string; terms: CartDiscountTerms }
    | { id: string; code: string; error: DiscountCodeError }
    | null;
  giftCard:
    | { id: string; code: string; balance: number }
    | { id: string; code: string; error: GiftCardError }
    | null;
  addressStep: CartAddressStep | null;
  account: CartAccount;
  lines: CartViewLine[];
  labels: Record<
    | "title"
    | "summary"
    | "empty"
    | "emptyHint"
    | "keepShopping"
    | "quantity"
    | "orderLimit"
    | "decrease"
    | "increase"
    | "remove"
    | "subtotal"
    | "shipping"
    | "shipsTo"
    | "checkout"
    | "openingCheckout"
    | "secure"
    | "email"
    | "emailHint"
    | "reminder"
    | "discountCode"
    | "applyCode"
    | "discount"
    | "total"
    | "discountApplied"
    | "giftCard"
    | "giftCardNote"
    | "giftCardNoteSpent",
    string
  >;
  errors: Record<CheckoutState["error"] | "discountBusy" | "network", string>;
}

export type CartAccount =
  | {
      addresses: { id: string; label: string }[];
      labels: Record<"shipTo" | "otherAddress", string>;
    }
  | { signInHref: string; label: string };

const discountCodeErrors = {
  unknown: "discountUnknown",
  expired: "discountExpired",
  usedUp: "discountUsedUp",
  minimum: "discountMinimum",
  giftCardEmpty: "giftCardEmpty",
  giftCardDisabled: "giftCardDisabled",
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
  headingRef: sheetHeadingRef,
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
  lineQuantityLimit,
  contact,
  hasDiscountCodes,
  discount,
  giftCard,
  addressStep,
  account,
  lines: savedLines,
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
  const pageHeadingRef = React.useRef<HTMLHeadingElement>(null);
  const { listRef, onLineRemove, onLineRemoveFailed } = useLineRemovalFocus(
    lines,
    sheetHeadingRef ?? pageHeadingRef,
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
  const appliedCode = discount?.code ?? giftCard?.code ?? null;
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
    setSettledState(state);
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
    if (quantity === 0) onLineRemove(line.variantId);
    React.startTransition(async () => {
      setOptimisticLines({ variantId: line.variantId, quantity });
      addPendingCount(quantity - line.quantity);
      const result = await reachServer(
        () => updateCartLine(slug, locale, line.variantId, quantity),
        line.variantId,
      );
      if (quantity === 0 && !result.isReached) {
        onLineRemoveFailed(line.variantId);
      }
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
  const giftCardAmount =
    giftCard && "balance" in giftCard
      ? getGiftCardAmount(giftCard.balance, lines)
      : null;
  const discountAmount =
    cartDiscount && "amount" in cartDiscount
      ? cartDiscount.amount
      : giftCardAmount;
  const codeError =
    discountState && discountState !== settledCodeError
      ? errors[discountCodeErrors[discountState.error]]
      : null;
  const codeProblem =
    discount && "error" in discount
      ? errors[discountCodeErrors[discount.error]]
      : giftCard && "error" in giftCard
        ? errors[giftCard.error]
        : null;
  const discountNote =
    codeProblem ??
    (giftCard && "balance" in giftCard && giftCardAmount !== null
      ? giftCard.balance > giftCardAmount
        ? labels.giftCardNote.replace(
            "{amount}",
            isolate(
              formatPrice(
                giftCard.balance - giftCardAmount,
                currency,
                displayLocale,
              ),
            ),
          )
        : labels.giftCardNoteSpent
      : appliedCode && discountAmount === null
        ? errors.discountMinimum
        : null);

  const isSheet = variant === "sheet";
  const [showsContactFields, setShowsContactFields] = React.useState(false);

  if (lines.length === 0) {
    const emptyCart = (
      <CartEmpty
        isSheet={isSheet}
        storeHref={storeHref}
        hasAccent={hasAccent}
        labels={labels}
        onNavigate={onNavigate}
      />
    );
    if (isSheet) return emptyCart;
    return (
      <Main
        id={MAIN_CONTENT_ID}
        className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-6 bg-(--s-background) px-4 pt-6 pb-12 md:px-6 lg:gap-8 lg:px-12 lg:pt-14 lg:pb-24"
      >
        <h1
          ref={pageHeadingRef}
          tabIndex={-1}
          className={cn(cartLayout.pageHeading, "outline-none")}
        >
          {labels.title}
        </h1>
        {emptyCart}
      </Main>
    );
  }

  const checkoutDisabled = isCheckingOut || isOverStock;
  const isAddressError =
    state?.error === "addressRequired" || state?.error === "addressInvalid";
  const isEmailError =
    state?.error === "emailRequired" || state?.error === "emailInvalid";
  if (isSheet && isEmailError && !showsContactFields) {
    setShowsContactFields(true);
  }
  const emailError =
    state && isEmailError && state !== settledState
      ? errors[state.error]
      : null;

  const Root = isSheet ? "div" : Main;

  return (
    <Root
      id={isSheet ? undefined : MAIN_CONTENT_ID}
      className={isSheet ? "flex min-h-0 flex-1 flex-col" : cartLayout.pageMain}
    >
      <div
        className={
          isSheet
            ? "min-h-0 flex-1 overflow-y-auto px-4 md:px-6"
            : cartLayout.pageItemsColumn
        }
      >
        {isSheet ? null : (
          <h1
            ref={pageHeadingRef}
            tabIndex={-1}
            className={cn(cartLayout.pageHeading, "outline-none")}
          >
            {labels.title}
          </h1>
        )}
        <ul
          ref={listRef}
          className={
            isSheet
              ? "flex flex-col divide-y divide-(--s-line)"
              : cartLayout.pageList
          }
        >
          {lines.map((line) => (
            <CartLine
              key={line.variantId}
              line={line}
              isSheet={isSheet}
              lineQuantityLimit={lineQuantityLimit}
              labels={labels}
              price={price}
              networkError={
                networkFailure?.variantId === line.variantId
                  ? errors.network
                  : null
              }
              onNavigate={onNavigate}
              onQuantityChange={(quantity) => changeQuantity(line, quantity)}
            />
          ))}
        </ul>
      </div>

      <section
        aria-labelledby={`${id}-summary`}
        className={
          isSheet
            ? "flex flex-col gap-3 border-t border-(--s-line) px-4 pt-4 pb-6 md:px-6"
            : cartLayout.pageSummaryPanel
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
          role="status"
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
                  {giftCard ? labels.giftCard : labels.discount}{" "}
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
                  codeProblem ? "text-(--s-error)" : "text-(--s-soft)",
                )}
              >
                {discountNote}
              </p>
            ) : null}
          </div>
        ) : null}
        {discountAmount !== null ? (
          <div
            role="status"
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
          <span className="block font-medium text-(--s-foreground)">
            {labels.shipsTo}
          </span>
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
            <input
              type="hidden"
              name="giftCardId"
              value={giftCard && giftCardAmount !== null ? giftCard.id : ""}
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
            {addressStep && giftCard && giftCardAmount !== null ? null : (
              <CartSavedAddresses account={account} isSheet={isSheet} />
            )}
            {addressStep && giftCard && giftCardAmount !== null ? (
              <CartAddressFields
                step={addressStep}
                isSheet={isSheet}
                error={
                  state?.error === "addressRequired" && state !== settledState
                    ? state
                    : null
                }
              />
            ) : null}
            <Button
              type="submit"
              disabled={checkoutDisabled}
              focusableWhenDisabled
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
                "h-12 w-full rounded-(--s-radius-button) border-0 text-[15px]/5 font-medium transition-[background-color,opacity] duration-150 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid forced-colors:border",
                !isSheet && "lg:h-10 lg:text-base/6",
                checkoutDisabled
                  ? "bg-(--s-tile) text-(--s-disabled-foreground) opacity-100 shadow-[inset_0_0_0_1px_var(--s-line)] hover:bg-(--s-tile) active:not-aria-[haspopup]:translate-y-0"
                  : hasAccent
                    ? "hover:bg-(--store-accent-hover)!"
                    : "bg-(--s-action) text-(--s-action-foreground) hover:bg-(--s-action-hover)",
                isCheckingOut && "text-(--s-body)",
              )}
            >
              {isCheckingOut ? labels.openingCheckout : labels.checkout}
            </Button>
            <p role="status" className="sr-only">
              {isCheckingOut ? labels.openingCheckout : null}
            </p>
            <p className="text-xs/4 text-(--s-soft)">{labels.secure}</p>
            {"signInHref" in account ? (
              <Link
                href={account.signInHref}
                onClick={onNavigate}
                className="self-start text-xs/4 text-(--s-body) underline underline-offset-2 transition-colors hover:text-(--s-foreground)"
              >
                {account.label}
              </Link>
            ) : null}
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
        ) : state &&
          !isEmailError &&
          !(isAddressError && state === settledState) ? (
          <p role="alert" className="text-sm/5 text-(--s-error)">
            {errors[state.error]}
          </p>
        ) : null}
        {footer}
      </section>
    </Root>
  );
}

function CartSavedAddresses({
  account,
  isSheet,
}: {
  account: CartAccount;
  isSheet: boolean;
}) {
  const [addressId, setAddressId] = React.useState(
    "addresses" in account ? (account.addresses[0]?.id ?? "") : "",
  );
  if (!("addresses" in account) || account.addresses.length === 0) return null;

  return (
    <fieldset className="flex min-w-0 flex-col gap-2 border-t border-(--s-line) pt-3">
      <legend
        className={cn(
          "float-left mb-1 w-full p-0 text-[13px]/5 font-medium text-(--s-foreground)",
          !isSheet && "lg:text-sm/5",
        )}
      >
        {account.labels.shipTo}
      </legend>
      {[
        ...account.addresses,
        { id: "", label: account.labels.otherAddress },
      ].map((address) => (
        <label
          key={address.id || "other"}
          className={cn(
            "flex cursor-pointer items-start gap-2.5 text-[13px]/5 text-(--s-body)",
            !isSheet && "lg:text-sm/5",
          )}
        >
          <input
            type="radio"
            name="addressId"
            value={address.id}
            checked={addressId === address.id}
            onChange={() => setAddressId(address.id)}
            className="mt-0.5 size-4 shrink-0 accent-(--s-action)"
          />
          <span className="min-w-0 text-pretty">{address.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

interface CartEmptyProps extends Pick<
  CartViewProps,
  "storeHref" | "hasAccent" | "labels" | "onNavigate"
> {
  isSheet: boolean;
}

function CartEmpty({
  isSheet,
  storeHref,
  hasAccent,
  labels,
  onNavigate,
}: CartEmptyProps) {
  return (
    <div
      className={cn(
        "flex flex-col",
        isSheet &&
          "min-h-0 flex-1 justify-center overflow-y-auto px-4 py-8 md:px-6",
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
              "inline-flex h-11 items-center justify-center rounded-(--s-radius-button) px-6 text-[15px]/5 font-medium transition-[background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid",
              hasAccent
                ? "hover:bg-(--store-accent-hover)!"
                : "bg-(--s-action) text-(--s-action-foreground) hover:bg-(--s-action-hover)",
            )}
          >
            {labels.keepShopping}
          </Link>
        </EmptyContent>
      </Empty>
    </div>
  );
}
