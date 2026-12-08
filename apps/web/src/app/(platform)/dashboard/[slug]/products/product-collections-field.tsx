"use client";

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@skateshop/ui/components/combobox";
import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@skateshop/ui/components/field";
import Link from "next/link";
import { useId, useOptimistic, useState, useTransition } from "react";

import {
  addCollectionProductAction,
  removeCollectionProductAction,
} from "../collections/actions";

interface CollectionOption {
  id: string;
  name: string;
}

interface ProductCollectionsFieldProps {
  storeSlug: string;
  productId: string | null;
  collections: CollectionOption[];
  selectedIds: string[];
}

export function ProductCollectionsField({
  storeSlug,
  productId,
  collections,
  selectedIds,
}: ProductCollectionsFieldProps) {
  const [optimistic, setOptimistic] = useOptimistic(selectedIds);
  const [, startTransition] = useTransition();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const anchor = useComboboxAnchor();
  const id = useId();
  const names = new Map(collections.map((item) => [item.id, item.name]));
  const getName = (value: string) => names.get(value) ?? "Collection";

  if (collections.length === 0) {
    return (
      <FieldSet className="gap-1.5">
        <FieldLegend
          variant="label"
          className="text-xs leading-4 font-normal text-muted-foreground"
        >
          Collections
        </FieldLegend>
        <FieldDescription className="text-[0.8125rem] leading-4.5">
          This store has no collections yet.{" "}
          <Link
            href={`/dashboard/${storeSlug}/collections/new`}
            className="text-foreground underline underline-offset-4"
          >
            Make one
          </Link>{" "}
          to group products for shoppers.
        </FieldDescription>
      </FieldSet>
    );
  }

  if (!productId) {
    return (
      <FieldSet className="gap-1.5">
        <FieldLegend
          variant="label"
          className="text-xs leading-4 font-normal text-muted-foreground"
        >
          Collections
        </FieldLegend>
        <FieldDescription className="text-[0.8125rem] leading-4.5">
          Add the product to collections after you create it.
        </FieldDescription>
      </FieldSet>
    );
  }

  function save(next: string[]) {
    if (!productId) return;
    const added = next.find((value) => !optimistic.includes(value));
    const removed = optimistic.find((value) => !next.includes(value));
    const change = added ?? removed;
    if (!change) return;
    setError("");
    startTransition(async () => {
      setOptimistic(next);
      const isSaved = await (
        added
          ? addCollectionProductAction(storeSlug, change, productId)
          : removeCollectionProductAction(storeSlug, change, productId)
      ).catch(() => false);
      if (!isSaved) {
        setError("The collections changed. Reload the page and try again.");
      } else {
        setStatus(
          added
            ? `Added to ${getName(change)}.`
            : `Removed from ${getName(change)}.`,
        );
      }
    });
  }

  return (
    <Field className="gap-1.5">
      <FieldLabel
        htmlFor={`${id}-input`}
        className="text-xs leading-4 font-normal text-muted-foreground"
      >
        Collections
      </FieldLabel>
      <Combobox
        multiple
        value={optimistic}
        onValueChange={(value) => {
          if (Array.isArray(value)) save(value);
        }}
        itemToLabel={(value) => getName(value)}
      >
        <ComboboxChips ref={anchor} className="min-h-9">
          <ComboboxValue>
            {(values: string[]) =>
              values.map((value) => (
                <ComboboxChip
                  key={value}
                  value={value}
                  removeLabel={`Remove from ${getName(value)}`}
                >
                  {getName(value)}
                </ComboboxChip>
              ))
            }
          </ComboboxValue>
          <ComboboxChipsInput
            id={`${id}-input`}
            placeholder={optimistic.length === 0 ? "Add to a collection" : ""}
            dir="auto"
            aria-describedby={`${id}-description`}
          />
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty>No collections match.</ComboboxEmpty>
          <ComboboxList>
            {collections.map((collection) => (
              <ComboboxItem
                key={collection.id}
                value={collection.id}
                label={collection.name}
              >
                {collection.name}
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <FieldDescription
        id={`${id}-description`}
        className="text-[0.8125rem] leading-4.5"
      >
        Changes here save right away.
      </FieldDescription>
      <p role="status" className="sr-only">
        {status}
      </p>
      {error && (
        <p
          role="alert"
          className="text-[0.8125rem] leading-4.5 text-destructive"
        >
          {error}
        </p>
      )}
    </Field>
  );
}
