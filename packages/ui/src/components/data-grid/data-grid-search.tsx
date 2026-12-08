"use client";

import type { DataGridFeatures } from "@skateshop/ui/lib/data-grid-features";
import type { ReactTable, RowData } from "@tanstack/react-table";

import { Button } from "@skateshop/ui/components/button";
import { Input } from "@skateshop/ui/components/input";
import { useDebouncedCallback } from "@skateshop/ui/hooks/use-debounced-callback";
import { ChevronDownIcon, ChevronUpIcon, XIcon } from "lucide-react";
import * as React from "react";

interface DataGridSearchProps<TData extends RowData> {
  table: ReactTable<DataGridFeatures, TData, unknown>;
}

export function DataGridSearch<TData extends RowData>({
  table,
}: DataGridSearchProps<TData>) {
  return (
    <table.Subscribe
      selector={(state) => ({
        searchOpen: state.searchOpen,
        searchQuery: state.searchQuery,
        matchIndex: state.searchMatchIndex,
        matchCount: table.getSearchMatches().length,
      })}
    >
      {(searchState) => (
        <DataGridSearchContent table={table} {...searchState} />
      )}
    </table.Subscribe>
  );
}

interface DataGridSearchContentProps<
  TData extends RowData,
> extends DataGridSearchProps<TData> {
  searchOpen: boolean;
  searchQuery: string;
  matchIndex: number;
  matchCount: number;
}

const DataGridSearchContent = React.memo(
  DataGridSearchContentImpl,
  (prev, next) => {
    if (prev.table !== next.table) return false;
    if (prev.searchOpen !== next.searchOpen) return false;

    if (!next.searchOpen) return true;

    return (
      prev.matchIndex === next.matchIndex && prev.matchCount === next.matchCount
    );
  },
) as typeof DataGridSearchContentImpl;

function DataGridSearchContentImpl<TData extends RowData>({
  table,
  searchOpen,
  searchQuery,
  matchIndex,
  matchCount,
}: DataGridSearchContentProps<TData>) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const isComposingRef = React.useRef(false);
  const [hasQuery, setHasQuery] = React.useState(searchQuery.length > 0);
  const [prevSearchOpen, setPrevSearchOpen] = React.useState(searchOpen);
  if (searchOpen !== prevSearchOpen) {
    setPrevSearchOpen(searchOpen);
    if (!searchOpen) setHasQuery(false);
  }

  React.useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return;
    }

    isComposingRef.current = false;
  }, [searchOpen]);

  React.useEffect(() => {
    if (!searchOpen) return;

    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        table.closeSearch();
      }
    }

    document.addEventListener("keydown", onEscape);

    return () => document.removeEventListener("keydown", onEscape);
  }, [searchOpen, table]);

  const debouncedSearch = useDebouncedCallback((query: string) => {
    table.setSearchQuery(query);
  }, 150);

  function onCompositionStart() {
    isComposingRef.current = true;
  }

  function onCompositionEnd(event: React.CompositionEvent<HTMLInputElement>) {
    isComposingRef.current = false;
    const value = event.currentTarget.value;
    setHasQuery(value.length > 0);
    debouncedSearch(value);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    event.stopPropagation();

    if (event.key === "Enter") {
      if (event.nativeEvent.isComposing) return;
      event.preventDefault();
      if (event.shiftKey) {
        table.goToPrevSearchMatch();
      } else {
        table.goToNextSearchMatch();
      }
    }
  }

  function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (isComposingRef.current) return;
    const value = event.target.value;
    setHasQuery(value.length > 0);
    debouncedSearch(value);
  }

  function onClose() {
    table.closeSearch();
  }

  function onPrevMatch() {
    table.goToPrevSearchMatch();
  }

  function onNextMatch() {
    table.goToNextSearchMatch();
  }

  if (!searchOpen) return null;

  return (
    <div
      role="search"
      data-slot="data-grid-search"
      className="absolute inset-e-4 top-4 z-50 flex max-w-[calc(100%-2rem)] animate-in flex-col gap-2 rounded-lg border bg-background p-2 shadow-lg fade-in-0 slide-in-from-top-2"
    >
      <div className="flex items-center gap-2">
        <Input
          aria-label="Find in table"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="Find in table..."
          className="w-64 min-w-0"
          ref={inputRef}
          defaultValue={searchQuery}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onCompositionStart={onCompositionStart}
          onCompositionEnd={onCompositionEnd}
        />
        <div className="flex items-center gap-1">
          <Button
            aria-label="Previous match"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onPrevMatch}
            onPointerDown={onTriggerPointerDown}
            disabled={matchCount === 0}
          >
            <ChevronUpIcon aria-hidden="true" />
          </Button>
          <Button
            aria-label="Next match"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onNextMatch}
            onPointerDown={onTriggerPointerDown}
            disabled={matchCount === 0}
          >
            <ChevronDownIcon aria-hidden="true" />
          </Button>
          <Button
            aria-label="Close search"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onClose}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div
        role="status"
        className="flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground"
      >
        {matchCount > 0 ? (
          <span>{`${matchIndex + 1} of ${matchCount}`}</span>
        ) : hasQuery ? (
          <span>No results</span>
        ) : (
          <span>Type to search</span>
        )}
      </div>
    </div>
  );
}

function onTriggerPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.hasPointerCapture(event.pointerId)) {
    target.releasePointerCapture(event.pointerId);
  }

  // Keeps the trigger from taking focus from the input.
  if (event.button === 0 && !event.ctrlKey && event.pointerType === "mouse") {
    event.preventDefault();
  }
}
