"use client";

import type {
  CollectionProductOption,
  OwnerCollection,
} from "@skateshop/db/collections";

import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@skateshop/ui/components/combobox";
import {
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@skateshop/ui/components/field";
import { ArrowDownIcon, ArrowUpIcon, PackageIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useId, useOptimistic, useState, useTransition } from "react";

import {
  addCollectionProductAction,
  removeCollectionProductAction,
  reorderCollectionProductsAction,
} from "./actions";
import { getMoveTarget, useMoveFocus } from "./use-move-focus";

type CollectionProduct = OwnerCollection["products"][number];

const noSelection: string[] = [];

interface CollectionProductsProps {
  storeSlug: string;
  collectionId: string;
  products: CollectionProduct[];
  options: CollectionProductOption[];
}

export function CollectionProducts({
  storeSlug,
  collectionId,
  products,
  options,
}: CollectionProductsProps) {
  const [optimistic, setOptimistic] = useOptimistic(products);
  const [, startTransition] = useTransition();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const focusAfterChange = useMoveFocus();
  const controlId = (productId: string, control: string) =>
    `${id}-${productId}-${control}`;
  const inputId = `${id}-add`;

  const memberIds = new Set(optimistic.map((product) => product.id));
  const available = options.filter((option) => !memberIds.has(option.id));

  function save(
    next: CollectionProduct[],
    message: string,
    action: () => Promise<boolean>,
  ) {
    setError("");
    startTransition(async () => {
      setOptimistic(next);
      const isSaved = await action().catch(() => false);
      if (isSaved) setStatus(message);
      else setError("The collection changed. Reload the page and try again.");
    });
  }

  function add(productId: string) {
    const option = options.find((item) => item.id === productId);
    if (!option || memberIds.has(productId)) return;
    save([...optimistic, option], `${option.name} added to the end.`, () =>
      addCollectionProductAction(storeSlug, collectionId, productId),
    );
  }

  function move(index: number, offset: -1 | 1) {
    const next = [...optimistic];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(index + offset, 0, moved);
    focusAfterChange(
      controlId(moved.id, getMoveTarget(index, offset, next.length)),
    );
    save(next, `${moved.name} moved to position ${index + offset + 1}.`, () =>
      reorderCollectionProductsAction(
        storeSlug,
        collectionId,
        next.map((product) => product.id),
      ),
    );
  }

  function remove(index: number) {
    const removed = optimistic[index];
    if (!removed) return;
    const neighbor = optimistic[index + 1] ?? optimistic[index - 1];
    focusAfterChange(neighbor ? controlId(neighbor.id, "remove") : inputId);
    save(
      optimistic.filter((product) => product.id !== removed.id),
      `${removed.name} removed.`,
      () => removeCollectionProductAction(storeSlug, collectionId, removed.id),
    );
  }

  return (
    <FieldSet className="min-w-0">
      <FieldLegend>Products</FieldLegend>
      <FieldDescription>
        Shoppers see them in this order. Changes here save right away.
      </FieldDescription>

      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor={inputId}>Add a product</FieldLabel>
        <Combobox
          multiple
          value={noSelection}
          open={isOpen}
          onOpenChange={setIsOpen}
          onValueChange={(value) => {
            const [productId] = value;
            if (typeof productId !== "string") return;
            add(productId);
            setIsOpen(false);
          }}
        >
          <ComboboxInput
            id={inputId}
            placeholder="Search products"
            dir="auto"
            className="h-9 w-full"
          />
          <ComboboxContent>
            <ComboboxEmpty>
              {available.length > 0
                ? "No products match."
                : "Every product is already in this collection."}
            </ComboboxEmpty>
            <ComboboxList>
              {available.map((option) => (
                <ComboboxItem
                  key={option.id}
                  value={option.id}
                  label={option.name}
                >
                  <ProductThumb url={option.imageUrl} />
                  <span className="truncate">{option.name}</span>
                  {option.status === "draft" && (
                    <span className="ms-auto text-xs text-muted-foreground">
                      Draft
                    </span>
                  )}
                </ComboboxItem>
              ))}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>

      {optimistic.length > 0 ? (
        <ol className="flex flex-col overflow-hidden rounded-xl border bg-card">
          {optimistic.map((product, index) => (
            <li
              key={product.id}
              className="flex items-center gap-3 border-b px-3 py-2.5 last:border-b-0"
            >
              <span
                aria-hidden="true"
                className="w-5 shrink-0 text-center font-mono text-xs text-muted-foreground tabular-nums"
              >
                {index + 1}
              </span>
              <ProductThumb url={product.imageUrl} size="md" />
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Link
                  href={`/dashboard/${storeSlug}/products/${product.id}`}
                  className="truncate rounded-sm text-sm leading-5 font-medium text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {product.name || "Untitled product"}
                </Link>
                {product.status !== "active" && (
                  <Badge className="shrink-0 bg-muted text-muted-foreground">
                    {product.status === "draft" ? "Draft" : "Archived"}
                  </Badge>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  id={controlId(product.id, "earlier")}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === 0}
                  aria-label={`Move ${product.name} up`}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUpIcon aria-hidden="true" />
                </Button>
                <Button
                  id={controlId(product.id, "later")}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === optimistic.length - 1}
                  aria-label={`Move ${product.name} down`}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDownIcon aria-hidden="true" />
                </Button>
                <Button
                  id={controlId(product.id, "remove")}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${product.name}`}
                  onClick={() => remove(index)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          No products yet. Search above to add some.
        </p>
      )}
      <p role="status" className="sr-only">
        {status}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </FieldSet>
  );
}

function ProductThumb({
  url,
  size = "sm",
}: {
  url: string | null;
  size?: "sm" | "md";
}) {
  const className =
    size === "md" ? "size-10 rounded-md" : "size-6 rounded-[5px]";
  if (!url) {
    return (
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center bg-muted text-muted-foreground ${className}`}
      >
        <PackageIcon className="size-3.5" />
      </span>
    );
  }
  return (
    <Image
      src={url}
      alt=""
      width={size === "md" ? 40 : 24}
      height={size === "md" ? 40 : 24}
      className={`shrink-0 bg-muted object-cover ${className}`}
    />
  );
}
