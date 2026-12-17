"use client";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { LockIcon, ShoppingBagIcon, XIcon } from "lucide-react";
import * as React from "react";

import {
  cardActionClassName,
  CardActionIcon,
} from "@/app/s/[slug]/[locale]/card-action";
import { CartLine } from "@/app/s/[slug]/[locale]/cart/cart-line";
import { useLineRemovalFocus } from "@/app/s/[slug]/[locale]/cart/use-line-removal-focus";
import {
  ProductTile,
  ProductTileAction,
  ProductTileBadge,
  ProductTilePrice,
} from "@/app/s/[slug]/[locale]/product-tile";
import { maxLineQuantity } from "@/lib/cart-limits";
import { formatPrice } from "@/lib/format";

import { demoCurrency, demoProducts, getDemoProductHref } from "./demo-data";

const lowStockThreshold = 5;
const addedDisplayMs = 1200;

export type StoreWindowLabels = Record<
  | "title"
  | "close"
  | "empty"
  | "add"
  | "added"
  | "lowStock"
  | "quantity"
  | "orderLimit"
  | "decrease"
  | "increase"
  | "remove"
  | "subtotal"
  | "checkout"
  | "secure"
  | "cart",
  string
>;

interface StoreWindowProps {
  domain: string;
  storeName: string;
  headline: string;
  tagline: string;
  surface: Record<string, string>;
  themeStyle: Record<string, string>;
  labels: StoreWindowLabels;
  className?: string;
}

function price(amount: number) {
  return formatPrice(amount, demoCurrency, "en");
}

export function StoreWindow({
  domain,
  storeName,
  headline,
  tagline,
  surface,
  themeStyle,
  labels,
  className,
}: StoreWindowProps) {
  const [quantities, setQuantities] = React.useState<Record<string, number>>(
    {},
  );
  const [isCartOpen, setIsCartOpen] = React.useState(false);
  const [addedId, setAddedId] = React.useState<string | null>(null);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const cartButtonRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (addedId === null) return;
    const timeout = setTimeout(() => setAddedId(null), addedDisplayMs);
    return () => clearTimeout(timeout);
  }, [addedId]);

  React.useEffect(() => {
    if (isCartOpen) titleRef.current?.focus({ preventScroll: true });
  }, [isCartOpen]);

  const lines = demoProducts
    .filter((product) => (quantities[product.variantId] ?? 0) > 0)
    .map((product) => ({
      variantId: product.variantId,
      productName: product.name,
      variantName: product.variantName,
      href: getDemoProductHref(product.slug),
      image: { url: product.image, alt: null },
      unitPrice: product.price,
      available: product.stock,
      stockNote: null,
      quantity: quantities[product.variantId] ?? 0,
    }));
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  const { listRef, onLineRemove } = useLineRemovalFocus(lines, titleRef);

  function setQuantity(variantId: string, quantity: number) {
    if (quantity === 0) onLineRemove(variantId);
    setQuantities((current) => ({ ...current, [variantId]: quantity }));
  }

  function add(variantId: string, stock: number) {
    setQuantities((current) => ({
      ...current,
      [variantId]: Math.min((current[variantId] ?? 0) + 1, stock),
    }));
    setAddedId(variantId);
    setIsCartOpen(true);
  }

  function closeCart() {
    setIsCartOpen(false);
    cartButtonRef.current?.focus({ preventScroll: true });
  }

  return (
    <div
      data-surface="store"
      data-ui=""
      data-visual=""
      {...surface}
      style={
        {
          ...themeStyle,
          "--s-font-sans": "var(--font-sans)",
          "--s-ring": "var(--landing-ring)",
        } as React.CSSProperties
      }
      className={cn(
        "relative flex flex-col overflow-hidden bg-(--s-background) font-(family-name:--s-font-ui) text-(--s-foreground)",
        className,
      )}
    >
      <div
        aria-hidden="true"
        dir="ltr"
        className="landing-mono flex h-10 shrink-0 items-center gap-2 border-b border-(--s-line) bg-(--s-subtle) px-4 text-[13px] text-(--s-soft) max-sm:hidden"
      >
        <LockIcon className="size-3 shrink-0" />
        <span className="truncate">kickflip.{domain}</span>
      </div>
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-(--s-line) px-4 md:px-5">
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-(--s-radius-button) bg-(--s-brand-tile-bg) text-sm font-semibold text-(--s-brand-tile-fg)"
          >
            K
          </span>
          <span className="truncate text-sm font-semibold tracking-[0.02em] uppercase">
            {storeName}
          </span>
        </span>
        <button
          ref={cartButtonRef}
          type="button"
          aria-expanded={isCartOpen}
          aria-controls="landing-cart"
          onClick={() => setIsCartOpen((open) => !open)}
          className="relative inline-flex size-10 items-center justify-center rounded-(--s-radius-button) transition-colors hover:bg-(--s-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
        >
          <ShoppingBagIcon aria-hidden="true" className="size-5" />
          <span className="sr-only">
            {labels.cart}, {itemCount}
          </span>
          {itemCount > 0 ? (
            <span
              aria-hidden="true"
              className="absolute inset-e-0.5 top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-(--s-action) px-1 text-[11px] font-medium text-(--s-action-foreground) tabular-nums"
            >
              {itemCount}
            </span>
          ) : null}
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          inert={isCartOpen}
          className="flex flex-1 flex-col gap-5 px-4 py-4 sm:pt-5 sm:pb-6 md:px-5"
        >
          <div className="flex min-h-32 flex-1 flex-col justify-end gap-1.5 rounded-(--s-radius-tile) bg-(--store-accent) p-5 text-(--store-accent-foreground) shadow-(--s-accent-edge) max-lg:hidden">
            <p className="text-2xl/7 font-(--s-heading-weight) tracking-(--s-heading-tracking) text-balance sm:text-[28px]/8">
              {headline}
            </p>
            <p className="max-w-[44ch] text-sm/5 text-pretty opacity-80">
              {tagline}
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">
            {demoProducts.map((product, index) => (
              <ProductTile
                key={product.variantId}
                href={getDemoProductHref(product.slug)}
                name={product.name}
                image={{ url: product.image }}
                imageSizes="(min-width: 1280px) 190px, (min-width: 640px) 28vw, 45vw"
                isImageEager
                isPrefetched={false}
                badge={
                  product.stock <= lowStockThreshold ? (
                    <ProductTileBadge className="bg-(--s-badge-bg) text-(--s-badge-fg) shadow-(--s-badge-shadow)">
                      {labels.lowStock.replace(
                        "{count}",
                        String(product.stock),
                      )}
                    </ProductTileBadge>
                  ) : null
                }
                price={
                  <ProductTilePrice formattedPrice={price(product.price)} />
                }
                action={
                  <ProductTileAction>
                    <Button
                      type="button"
                      onClick={() => add(product.variantId, product.stock)}
                      className={cardActionClassName}
                    >
                      <CardActionIcon
                        status={
                          addedId === product.variantId ? "added" : "idle"
                        }
                      />
                      <span className="sr-only">
                        {addedId === product.variantId
                          ? labels.added
                          : labels.add}{" "}
                        {product.name}
                      </span>
                    </Button>
                  </ProductTileAction>
                }
                className={index === 2 ? "max-sm:hidden" : undefined}
              />
            ))}
          </ul>
        </div>
        <div
          aria-hidden="true"
          onClick={closeCart}
          className={cn(
            "absolute inset-0 z-20 bg-black/20 transition-opacity duration-200 motion-reduce:transition-none",
            isCartOpen ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        />
        <section
          id="landing-cart"
          aria-labelledby="landing-cart-title"
          inert={!isCartOpen}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeCart();
          }}
          className={cn(
            "absolute inset-y-0 inset-e-0 z-30 flex w-[min(100%,21rem)] flex-col border-s border-(--s-line) bg-(--s-background) shadow-(--s-menu-shadow) transition-[translate,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
            isCartOpen
              ? "translate-x-0 transition-[translate]"
              : "invisible translate-x-full rtl:-translate-x-full",
          )}
        >
          <div className="flex h-14 shrink-0 items-center gap-3 border-b border-(--s-line) ps-4 pe-2">
            <h3
              id="landing-cart-title"
              ref={titleRef}
              tabIndex={-1}
              className="min-w-0 flex-1 truncate text-base/6 font-medium outline-none"
            >
              {labels.title}
            </h3>
            <button
              type="button"
              aria-label={labels.close}
              onClick={closeCart}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-(--s-radius-button) transition-colors hover:bg-(--s-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
            >
              <XIcon aria-hidden="true" className="size-5" />
            </button>
          </div>
          {lines.length === 0 ? (
            <p className="px-4 py-6 text-sm/5 text-(--s-body)">
              {labels.empty}
            </p>
          ) : (
            <>
              <ul
                ref={listRef}
                className="flex min-h-0 flex-1 flex-col divide-y divide-(--s-line) overflow-y-auto px-4"
              >
                {lines.map((line) => (
                  <CartLine
                    key={line.variantId}
                    line={line}
                    isSheet
                    lineQuantityLimit={maxLineQuantity}
                    labels={labels}
                    price={price}
                    onQuantityChange={(quantity) =>
                      setQuantity(line.variantId, quantity)
                    }
                  />
                ))}
              </ul>
              <div className="flex flex-col gap-3 border-t border-(--s-line) px-4 pt-4 pb-5">
                <div className="flex items-baseline justify-between gap-4 text-sm/5">
                  <span className="text-(--s-body)">{labels.subtotal}</span>
                  <span className="font-medium tabular-nums">
                    <bdi dir="ltr">{price(subtotal)}</bdi>
                  </span>
                </div>
                <a
                  href="#orders"
                  style={{
                    backgroundColor: "var(--store-accent)",
                    color: "var(--store-accent-foreground)",
                    boxShadow: "var(--s-accent-edge)",
                  }}
                  className="inline-flex h-11 w-full items-center justify-center rounded-(--s-radius-button) text-[15px]/5 font-medium transition-[filter] duration-150 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid"
                >
                  {labels.checkout}
                </a>
                <p className="text-xs/4 text-(--s-soft)">{labels.secure}</p>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
