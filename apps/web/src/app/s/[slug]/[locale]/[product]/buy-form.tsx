"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import * as React from "react";

import { VariantName } from "@/components/variant-name";
import { isolate } from "@/lib/format";
import { getNameDirection } from "@/lib/locales";
import { resolveVariant } from "@/lib/variant-link";

import type { AddToCartState } from "../cart/actions";

import { useAddToCart } from "../use-add-to-cart";
import { useProductSelection } from "./product-selection";

interface BuyFormVariant {
  id: string;
  name: string;
  price: string;
  stock: number;
  isSoldOut: boolean;
}

export interface BuyFormProps {
  slug: string;
  locale: string;
  productName: string;
  cartHref: string;
  hasAccent: boolean;
  variants: BuyFormVariant[];
  canAcceptPayments: boolean;
  lineQuantityLimit: number;
  labels: Record<
    | "options"
    | "addToCart"
    | "adding"
    | "soldOut"
    | "variantSoldOut"
    | "variantsSoldOut"
    | "chosenSoldOut"
    | "chosenMissing"
    | "added"
    | "viewCart"
    | "inStock"
    | "orderLimit",
    string
  >;
  errors: Record<Extract<AddToCartState, { error: unknown }>["error"], string>;
  isLoading?: boolean;
  hasStickyBar?: boolean;
  onAdded?: () => void;
}

export const buyFormLayout = {
  form: "flex flex-col gap-4 lg:gap-6",
  optionsSection: "flex flex-col gap-2 lg:gap-3",
  optionsHeader: "flex items-baseline justify-between gap-3",
  optionsGroup: "flex w-auto flex-wrap gap-2",
  optionChip:
    "inline-flex h-10 min-w-16 flex-1 items-center justify-center rounded-(--s-radius-button) px-2.5 text-sm/5",
  ctaHeight: "h-12 w-full lg:h-10",
} as const;

export function BuyForm({
  slug,
  locale,
  productName,
  cartHref,
  hasAccent,
  variants,
  canAcceptPayments,
  lineQuantityLimit,
  labels,
  errors,
  isLoading = false,
  hasStickyBar = true,
  onAdded,
}: BuyFormProps) {
  const { selectedVariantId, onSelectVariant } = useProductSelection();
  const [state, formAction, isPending, opensSheet] = useAddToCart();
  const isAdded = state !== null && "status" in state && !opensSheet;
  const addedAt = state !== null && "status" in state ? state.at : null;
  const notifyAdded = React.useEffectEvent(() => onAdded?.());
  const formId = React.useId();
  const labelId = React.useId();
  const choiceNoteId = React.useId();
  const ctaRef = React.useRef<HTMLDivElement>(null);
  const [isStickyVisible, setIsStickyVisible] = React.useState(false);

  const firstAvailable = variants.find((variant) => !variant.isSoldOut);
  const {
    selected,
    soldOut: chosenSoldOut,
    isMissing: isChosenMissing,
  } = resolveVariant(variants, selectedVariantId);
  const activeVariantId = selected?.id ?? null;

  const stockLabel =
    selected && !selected.isSoldOut && !isLoading
      ? labels.inStock.replace("{count}", String(selected.stock))
      : null;
  const limitNote =
    selected && !selected.isSoldOut && selected.stock > lineQuantityLimit
      ? labels.orderLimit
      : null;

  const soldOutVariants = isLoading
    ? []
    : variants.filter(
        (variant) => variant.isSoldOut && variant !== chosenSoldOut,
      );
  const soldOutNote =
    firstAvailable && soldOutVariants.length > 0
      ? soldOutVariants.length === 1
        ? labels.variantSoldOut.replace(
            "{variant}",
            isolate(soldOutVariants[0]!.name),
          )
        : labels.variantsSoldOut.replace(
            "{variants}",
            new Intl.ListFormat(locale, {
              style: "long",
              type: "conjunction",
            }).format(soldOutVariants.map((variant) => isolate(variant.name))),
          )
      : null;

  const choiceNote = chosenSoldOut
    ? labels.chosenSoldOut.replace("{variant}", isolate(chosenSoldOut.name))
    : isChosenMissing
      ? labels.chosenMissing
      : null;

  const canBuy = !isLoading && canAcceptPayments && Boolean(firstAvailable);

  React.useEffect(() => {
    if (addedAt !== null) notifyAdded();
  }, [addedAt]);

  React.useEffect(() => {
    const target = ctaRef.current;
    if (!target || !canBuy || !hasStickyBar) {
      setIsStickyVisible(false);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setIsStickyVisible(!entry.isIntersecting);
      },
      { rootMargin: "-56px 0px 0px 0px", threshold: 0 },
    );

    observer.observe(target);
    // Set here because Next keeps visited pages hidden in the DOM, still matching `:has()`.
    target.toggleAttribute("data-has-sticky-bar", true);
    return () => {
      observer.disconnect();
      target.removeAttribute("data-has-sticky-bar");
    };
  }, [canBuy, hasStickyBar]);

  const primaryButtonStyle = hasAccent
    ? {
        backgroundColor: "var(--store-accent)",
        color: "var(--store-accent-foreground)",
        boxShadow: "var(--s-accent-edge)",
      }
    : undefined;

  const primaryButtonClassName = cn(
    "rounded-(--s-radius-button) border-0 font-medium transition-[background-color,opacity,filter] duration-150 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid aria-disabled:opacity-50 forced-colors:border",
    hasAccent
      ? "hover:brightness-95"
      : isPending
        ? "bg-(--s-action-hover) text-(--s-action-foreground)"
        : "bg-(--s-action) text-(--s-action-foreground) hover:bg-(--s-action-hover)",
  );

  return (
    <>
      <form id={formId} action={formAction} className={buyFormLayout.form}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="locale" value={locale} />

        {isLoading ? (
          <>
            <div className={buyFormLayout.optionsSection}>
              <div className={buyFormLayout.optionsHeader}>
                <span className="text-[13px]/5 font-medium text-(--s-body) lg:text-sm/5 lg:font-normal">
                  {labels.options}
                </span>
                <Skeleton
                  aria-hidden="true"
                  className="h-4 w-16 self-center rounded-(--s-radius-badge)"
                />
              </div>
              <div aria-hidden="true" className={buyFormLayout.optionsGroup}>
                {variants.map((variant) => (
                  <Skeleton
                    key={variant.id}
                    className={buyFormLayout.optionChip}
                  >
                    <span className="invisible">
                      <VariantName name={variant.name} />
                    </span>
                  </Skeleton>
                ))}
              </div>
              <Skeleton
                aria-hidden="true"
                className="h-4 w-28 rounded-(--s-radius-badge)"
              />
            </div>
            <Button
              type="button"
              disabled
              style={primaryButtonStyle}
              className={cn(
                primaryButtonClassName,
                buyFormLayout.ctaHeight,
                "text-[15px]/5 opacity-40 lg:text-base/6",
              )}
            >
              {labels.addToCart}
            </Button>
          </>
        ) : (
          <>
            <div className={buyFormLayout.optionsSection}>
              <div className={buyFormLayout.optionsHeader}>
                <span
                  id={labelId}
                  className="text-[13px]/5 font-medium text-(--s-body) lg:text-sm/5 lg:font-normal"
                >
                  {labels.options}
                </span>
                {stockLabel ? (
                  <span className="text-[13px]/5 text-(--s-soft) tabular-nums lg:text-sm/5">
                    {stockLabel}
                  </span>
                ) : null}
              </div>

              <RadioGroup
                name="variantId"
                aria-labelledby={labelId}
                aria-describedby={choiceNote ? choiceNoteId : undefined}
                value={activeVariantId}
                onValueChange={onSelectVariant}
                required
                className={buyFormLayout.optionsGroup}
              >
                {variants.map((variant) => (
                  <label
                    key={variant.id}
                    className={cn(
                      "relative cursor-pointer transition-[box-shadow,background-color,color] duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--s-ring) has-focus-visible:outline-solid motion-reduce:transition-none",
                      buyFormLayout.optionChip,
                      variant.isSoldOut
                        ? "cursor-not-allowed text-(--s-disabled-foreground) line-through after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:border after:border-dashed after:border-(--s-control-line)"
                        : "bg-(--s-background) text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] hover:bg-(--s-subtle) has-data-checked:text-(--s-foreground) has-data-checked:shadow-[inset_0_0_0_1.5px_var(--s-foreground)] lg:text-(--s-body) lg:shadow-[inset_0_0_0_1px_var(--s-line)] lg:hover:text-(--s-foreground) lg:has-data-checked:bg-(--s-subtle) lg:has-data-checked:text-(--s-foreground) lg:has-data-checked:shadow-[inset_0_0_0_1.5px_var(--s-foreground)] dark:lg:has-data-checked:bg-(--s-tile) forced-colors:border forced-colors:has-data-checked:bg-[Highlight]! forced-colors:has-data-checked:text-[HighlightText] forced-colors:has-data-checked:forced-color-adjust-none",
                    )}
                  >
                    <RadioGroupItem
                      value={variant.id}
                      disabled={variant.isSoldOut}
                      className="absolute inset-0 aspect-auto size-auto border-0 opacity-0 after:hidden disabled:opacity-0"
                    />
                    <VariantName name={variant.name} />
                  </label>
                ))}
              </RadioGroup>

              {choiceNote ? (
                <p
                  id={choiceNoteId}
                  className="text-[13px]/5 text-(--s-foreground)"
                >
                  {choiceNote}
                </p>
              ) : null}
              {soldOutNote ? (
                <p className="text-xs/4 text-(--s-soft)">{soldOutNote}</p>
              ) : null}
              {limitNote ? (
                <p className="text-xs/4 text-(--s-soft)">{limitNote}</p>
              ) : null}
            </div>

            {!canAcceptPayments ? (
              <p className="rounded-(--s-radius-button) bg-(--s-subtle) px-3 py-2.5 text-sm/5 text-(--s-body) shadow-[inset_0_0_0_1px_var(--s-line)]">
                {errors.unavailable}
              </p>
            ) : !firstAvailable ? (
              <Button
                type="button"
                disabled
                className={cn(
                  buyFormLayout.ctaHeight,
                  "rounded-(--s-radius-button) border-0 bg-(--s-tile) text-[15px]/5 font-medium text-(--s-disabled-foreground) opacity-100 shadow-[inset_0_0_0_1px_var(--s-line)] lg:text-base/6",
                )}
              >
                {labels.soldOut}
              </Button>
            ) : (
              <div ref={ctaRef}>
                <Button
                  type="submit"
                  disabled={isPending || !selected || selected.isSoldOut}
                  focusableWhenDisabled
                  style={primaryButtonStyle}
                  className={cn(
                    primaryButtonClassName,
                    buyFormLayout.ctaHeight,
                    "text-[15px]/5 lg:text-base/6",
                  )}
                >
                  {isPending ? labels.adding : labels.addToCart}
                </Button>
              </div>
            )}

            <p role="status" className="text-sm/5 text-(--s-body) empty:hidden">
              {isAdded ? (
                <>
                  {labels.added}{" "}
                  <Link
                    href={cartHref}
                    className="text-(--s-foreground) underline underline-offset-4 transition-colors hover:text-(--s-body)"
                  >
                    {labels.viewCart}
                  </Link>
                </>
              ) : null}
            </p>
            {state && "error" in state ? (
              <p role="alert" className="text-sm/5 text-(--s-error)">
                {errors[state.error]}
              </p>
            ) : null}
          </>
        )}
      </form>

      {canBuy && isStickyVisible && selected ? (
        <div
          data-sticky-buy-bar=""
          className="fixed inset-x-0 bottom-0 z-30 flex h-(--s-sticky-bar-height) items-center justify-between gap-3 border-t border-(--s-line) bg-(--s-background) px-4 shadow-(--s-sticky-bar-shadow) lg:hidden"
        >
          <div className="flex min-w-max flex-1 flex-col">
            <span className="text-lg/6 font-medium tracking-[-0.02em] text-(--s-foreground) tabular-nums rtl:tracking-normal">
              <bdi dir="ltr">{selected.price}</bdi>
            </span>
            {state && "error" in state ? (
              <span className="line-clamp-2 w-0 min-w-full text-xs/4 text-(--s-error)">
                {errors[state.error]}
              </span>
            ) : isAdded ? (
              <Link
                href={cartHref}
                className="self-start truncate text-xs/4 text-(--s-foreground) underline underline-offset-4"
              >
                {labels.viewCart}
              </Link>
            ) : (
              <span className="flex w-0 min-w-full text-xs/4 text-(--s-soft)">
                <span dir={getNameDirection(productName)} className="truncate">
                  {productName} · <VariantName name={selected.name} />
                </span>
              </span>
            )}
          </div>
          <Button
            type="submit"
            form={formId}
            disabled={isPending || selected.isSoldOut}
            focusableWhenDisabled
            style={primaryButtonStyle}
            className={cn(
              primaryButtonClassName,
              "h-11 shrink px-[clamp(0.5rem,100vw-14rem,1.25rem)] text-[15px]/5 whitespace-normal",
            )}
          >
            {isPending ? labels.adding : labels.addToCart}
          </Button>
        </div>
      ) : null}
    </>
  );
}
