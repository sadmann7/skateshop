"use client";

import type { OwnerCollectionListItem } from "@skateshop/db/collections";

import {
  Sortable,
  SortableHandle,
  SortableItem,
} from "@skateshop/ui/components/sortable";
import { GripVerticalIcon } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";

import type { StoreLanguage } from "@/lib/locales";

import { reorderCollectionsAction } from "./actions";

interface CollectionsListProps {
  storeSlug: string;
  languages: StoreLanguage[];
  collections: OwnerCollectionListItem[];
}

function formatProductCount(count: number) {
  return count === 1 ? "1 product" : `${count} products`;
}

export function CollectionsList({
  storeSlug,
  languages,
  collections,
}: CollectionsListProps) {
  const [optimistic, setOptimistic] = useOptimistic(collections);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const otherLanguages = languages.slice(1);

  function reorder(order: string[]) {
    setError("");
    startTransition(async () => {
      setOptimistic((current) =>
        order.flatMap((id) => current.filter((item) => item.id === id)),
      );
      const isSaved = await reorderCollectionsAction(storeSlug, order).catch(
        () => false,
      );
      if (!isSaved)
        setError("The collections changed. Reload the page and try again.");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <Sortable
        aria-label="Collections"
        preview
        aria-busy={isPending || undefined}
        value={optimistic.map((collection) => collection.id)}
        onValueChange={reorder}
        getItemLabel={(collectionId) =>
          optimistic.find((collection) => collection.id === collectionId)
            ?.name || "Untitled collection"
        }
        className="flex flex-col rounded-xl border bg-card"
      >
        {({ order }) =>
          order.map((collectionId, index) => {
            const collection = optimistic.find(
              (item) => item.id === collectionId,
            );
            if (!collection) return null;
            const name = collection.name || "Untitled collection";
            const missing = otherLanguages.filter(
              (language) =>
                !collection.translatedLocales.includes(language.locale),
            );
            return (
              <SortableItem
                key={collection.id}
                value={collection.id}
                className="flex scroll-mb-16 items-center gap-3 border-b bg-card py-3 ps-2 pe-4 select-none first:rounded-t-xl last:rounded-b-xl last:border-b-0 data-drag-preview:rounded-xl! data-drag-preview:border-b-0! data-drag-preview:shadow-lg data-dragging:opacity-40 data-moving:relative data-moving:z-10 data-moving:rounded-xl data-moving:ring-2 data-moving:ring-ring"
              >
                <SortableHandle
                  value={collection.id}
                  aria-label={`Reorder ${name}`}
                  className="flex size-7 shrink-0 cursor-grab items-center justify-center rounded-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
                >
                  <GripVerticalIcon aria-hidden="true" className="size-4" />
                </SortableHandle>
                <span
                  aria-hidden="true"
                  className="w-5 shrink-0 font-mono text-xs text-muted-foreground tabular-nums in-data-drag-preview:invisible"
                >
                  {index + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <Link
                    href={`/dashboard/${storeSlug}/collections/${collection.id}`}
                    draggable={false}
                    className="self-start truncate rounded-sm text-sm leading-5 font-medium text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {name}
                  </Link>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs leading-4 text-muted-foreground">
                    <span>{formatProductCount(collection.productCount)}</span>
                    {missing.length > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full bg-warning"
                        />
                        Not in {missing.map((item) => item.label).join(", ")}
                      </span>
                    )}
                  </p>
                </div>
              </SortableItem>
            );
          })
        }
      </Sortable>
      <p className="text-sm text-muted-foreground">
        The store lists collections in this order. Changes save right away.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
