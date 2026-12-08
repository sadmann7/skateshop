"use client";

import type { OwnerCollectionListItem } from "@skateshop/db/collections";

import { Button } from "@skateshop/ui/components/button";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import Link from "next/link";
import { useId, useOptimistic, useState, useTransition } from "react";

import type { StoreLanguage } from "@/lib/locales";

import { reorderCollectionsAction } from "./actions";
import { getMoveTarget, useMoveFocus } from "./use-move-focus";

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
  const [, startTransition] = useTransition();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const listId = useId();
  const focusAfterMove = useMoveFocus();
  const controlId = (collectionId: string, control: string) =>
    `${listId}-${collectionId}-${control}`;
  const otherLanguages = languages.slice(1);

  function move(index: number, offset: -1 | 1) {
    const order = optimistic.map((collection) => collection.id);
    const [moved] = order.splice(index, 1);
    const movedName = optimistic[index]?.name || "Untitled collection";
    if (!moved) return;
    order.splice(index + offset, 0, moved);

    setError("");
    focusAfterMove(
      controlId(moved, getMoveTarget(index, offset, order.length)),
    );
    startTransition(async () => {
      setOptimistic((current) =>
        order.flatMap((id) => current.filter((item) => item.id === id)),
      );
      const isSaved = await reorderCollectionsAction(storeSlug, order).catch(
        () => false,
      );
      if (isSaved)
        setStatus(`${movedName} moved to position ${index + offset + 1}.`);
      else setError("The collections changed. Reload the page and try again.");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col overflow-hidden rounded-xl border bg-card">
        {optimistic.map((collection, index) => {
          const missing = otherLanguages.filter(
            (language) =>
              !collection.translatedLocales.includes(language.locale),
          );
          return (
            <li
              key={collection.id}
              className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0"
            >
              <span
                aria-hidden="true"
                className="w-5 shrink-0 font-mono text-xs text-muted-foreground tabular-nums"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Link
                  href={`/dashboard/${storeSlug}/collections/${collection.id}`}
                  className="self-start truncate rounded-sm text-sm leading-5 font-medium text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {collection.name || "Untitled collection"}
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
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  id={controlId(collection.id, "earlier")}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === 0}
                  aria-label={`Move ${collection.name} up`}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUpIcon aria-hidden="true" />
                </Button>
                <Button
                  id={controlId(collection.id, "later")}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === optimistic.length - 1}
                  aria-label={`Move ${collection.name} down`}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDownIcon aria-hidden="true" />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-muted-foreground">
        The store lists collections in this order. Changes save right away.
      </p>
      <p role="status" className="sr-only">
        {status}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
