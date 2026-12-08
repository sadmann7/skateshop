"use client";

import { sortable } from "@skateshop/ui/lib/sortable";
import { createParts } from "@ui-sdk/react/primitive";

const parts = createParts(sortable, {
  root: "ul",
  item: "li",
  handle: "button",
});

const Sortable = parts.Root;
const SortableItem = parts.Item;
const SortableHandle = parts.Handle;

export { Sortable, SortableHandle, SortableItem };
