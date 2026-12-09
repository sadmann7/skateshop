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
import {
  Sortable,
  SortableHandle,
  SortableItem,
} from "@skateshop/ui/components/sortable";
import { GripVerticalIcon, PackageIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useId, useOptimistic, useState, useTransition } from "react";

import {
  addCollectionProductAction,
  removeCollectionProductAction,
  reorderCollectionProductsAction,
} from "./actions";
import { useMoveFocus } from "./use-move-focus";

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
  const [isPending, startTransition] = useTransition();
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
      if (!isSaved)
        setError("The collection changed. Reload the page and try again.");
      else if (message) setStatus(message);
    });
  }

  function add(productId: string) {
    const option = options.find((item) => item.id === productId);
    if (!option || memberIds.has(productId)) return;
    save([...optimistic, option], `${option.name} added to the end.`, () =>
      addCollectionProductAction(storeSlug, collectionId, productId),
    );
  }

  function reorder(order: string[]) {
    const byId = new Map(optimistic.map((product) => [product.id, product]));
    const next = order.flatMap((productId) => {
      const product = byId.get(productId);
      return product ? [product] : [];
    });
    save(next, "", () =>
      reorderCollectionProductsAction(storeSlug, collectionId, order),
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
        <Sortable
          aria-label="Products in this collection"
          preview
          aria-busy={isPending || undefined}
          value={optimistic.map((product) => product.id)}
          onValueChange={reorder}
          getItemLabel={(productId) =>
            optimistic.find((product) => product.id === productId)?.name ||
            "Untitled product"
          }
          className="flex flex-col rounded-xl border bg-card"
        >
          {({ order }) =>
            order.map((productId, index) => {
              const product = optimistic.find((item) => item.id === productId);
              if (!product) return null;
              const name = product.name || "Untitled product";
              return (
                <SortableItem
                  key={product.id}
                  value={product.id}
                  className="flex scroll-my-16 items-center gap-3 border-b bg-card px-3 py-2.5 select-none first:rounded-t-xl last:rounded-b-xl last:border-b-0 data-drag-preview:rounded-xl! data-drag-preview:border-b-0! data-drag-preview:shadow-lg data-dragging:opacity-40 data-moving:relative data-moving:z-10 data-moving:rounded-xl data-moving:ring-2 data-moving:ring-ring"
                >
                  <SortableHandle
                    value={product.id}
                    aria-label={`Reorder ${name}`}
                    className="-ms-1 flex size-7 shrink-0 cursor-grab items-center justify-center rounded-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
                  >
                    <GripVerticalIcon aria-hidden="true" className="size-4" />
                  </SortableHandle>
                  <span
                    aria-hidden="true"
                    className="w-5 shrink-0 text-center font-mono text-xs text-muted-foreground tabular-nums in-data-drag-preview:invisible"
                  >
                    {index + 1}
                  </span>
                  <ProductThumb url={product.imageUrl} size="md" />
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Link
                      href={`/dashboard/${storeSlug}/products/${product.id}`}
                      draggable={false}
                      className="truncate rounded-sm text-sm leading-5 font-medium text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      {name}
                    </Link>
                    {product.status !== "active" && (
                      <Badge className="shrink-0 bg-muted text-muted-foreground">
                        {product.status === "draft" ? "Draft" : "Archived"}
                      </Badge>
                    )}
                  </div>
                  <Button
                    id={controlId(product.id, "remove")}
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${name}`}
                    onClick={() => remove(optimistic.indexOf(product))}
                    className="shrink-0"
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </SortableItem>
              );
            })
          }
        </Sortable>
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
