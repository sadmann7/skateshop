"use client";

import {
  Command,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandStatus,
} from "@skateshop/ui/components/command";
import {
  createDialogController,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@skateshop/ui/components/tooltip";
import { useAsyncOptions } from "@skateshop/ui/hooks/use-async-options";
import { useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { ArrowRightIcon, ImageIcon, SearchIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import type { getTextLanguage } from "@/lib/locales";

export interface SearchSuggestion {
  id: string;
  name: string;
  textLanguage: ReturnType<typeof getTextLanguage>;
  href: string;
  price: string;
  hasMultiplePrices: boolean;
  imageUrl: string | null;
}

interface StoreSearchLabels {
  trigger: string;
  input: string;
  placeholder: string;
  close: string;
  products: string;
  seeAll: string;
  prompt: string;
  searching: string;
  noResults: string;
  error: string;
  resultsOne: string;
  resultsMany: string;
  fromLabel: string;
}

interface StoreSearchProps {
  suggestionsUrl: string;
  searchHref: string;
  labels: StoreSearchLabels;
}

const storeSearch = createDialogController();

const searchShortcut = "mod+k /";

function subscribeToFrame() {
  return () => {};
}

function getIsFramed() {
  return window.self !== window.top;
}

function getIsFramedOnServer() {
  return false;
}

function withQuery(message: string, query: string) {
  const [before, after = ""] = message.split("{query}");
  return (
    <>
      {before}
      <bdi>{query}</bdi>
      {after}
    </>
  );
}

async function loadSuggestions(
  url: string,
  query: string,
  signal: AbortSignal,
): Promise<SearchSuggestion[]> {
  const response = await fetch(`${url}?q=${encodeURIComponent(query)}`, {
    signal,
  });
  if (!response.ok) throw new Error("Couldn't load search results.");
  return response.json();
}

export function StoreSearch({
  suggestionsUrl,
  searchHref,
  labels,
}: StoreSearchProps) {
  const modHint = useShortcutHint("mod+k");
  const isFramed = useSyncExternalStore(
    subscribeToFrame,
    getIsFramed,
    getIsFramedOnServer,
  );
  const shortcut = isFramed ? undefined : searchShortcut;

  return (
    <Dialog controller={storeSearch}>
      <Tooltip type="label" shortcut={shortcut}>
        <TooltipTrigger
          render={
            <DialogTrigger
              shortcut={shortcut}
              className="inline-flex size-10 items-center justify-center rounded-(--s-radius-button) text-(--s-header-fg) transition-colors hover:bg-(--s-header-hover) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none"
            />
          }
        >
          <SearchIcon
            aria-hidden="true"
            strokeWidth={1.5}
            className="size-5 shrink-0"
          />
        </TooltipTrigger>
        <TooltipContent side="bottom" className="s-ui">
          {labels.trigger}
          {shortcut ? (
            <>
              <kbd
                aria-hidden="true"
                data-slot="kbd"
                className="px-1 font-sans text-background/70"
              >
                {modHint.text}
              </kbd>
              <kbd
                aria-hidden="true"
                data-slot="kbd"
                className="-ms-1.5 px-1 font-sans text-background/70"
              >
                /
              </kbd>
            </>
          ) : null}
        </TooltipContent>
      </Tooltip>
      <DialogBackdrop className="bg-black/30 dark:bg-black/60" />
      <DialogContent
        initialFocus='[data-slot="command-input"]'
        className="s-ui fixed inset-x-0 top-0 mx-auto flex max-h-(--visual-viewport-height) w-full max-w-2xl origin-top flex-col overflow-hidden border-b border-(--s-line) bg-(--s-background) text-(--s-foreground) shadow-(--s-tile-shadow-hover) transition-[opacity,scale] duration-150 data-ending-style:scale-98 data-starting-style:scale-98 motion-reduce:transition-none md:top-[12svh] md:max-h-[min(36rem,76svh)] md:w-[calc(100%-3rem)] md:rounded-(--s-radius-tile) md:border"
      >
        <DialogTitle className="sr-only">{labels.trigger}</DialogTitle>
        <StoreSearchPanel
          suggestionsUrl={suggestionsUrl}
          searchHref={searchHref}
          labels={labels}
        />
      </DialogContent>
    </Dialog>
  );
}

function StoreSearchPanel({
  suggestionsUrl,
  searchHref,
  labels,
}: StoreSearchProps) {
  const [query, setQuery] = useState("");
  const search = useAsyncOptions<SearchSuggestion>(
    (text, { signal }) => loadSuggestions(suggestionsUrl, text, signal),
    { debounce: 150, minLength: 1 },
  );
  const trimmed = query.trim();
  const results = search.status === "error" ? [] : search.items;
  const isSearching = search.status === "loading" && results.length === 0;
  const resultsHref = `${searchHref}?${new URLSearchParams({ q: trimmed })}`;

  let status = "";
  if (trimmed === "") status = labels.prompt;
  else if (search.status === "error") status = labels.error;
  else if (isSearching) status = labels.searching;
  else if (results.length === 0) status = labels.noResults;
  const count = results.length === 1 ? labels.resultsOne : labels.resultsMany;

  return (
    <Command
      filter={false}
      status={search.status}
      onQueryChange={(text) => {
        setQuery(text);
        search.setQuery(text.trim());
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="relative shrink-0 **:data-[slot=command-input-wrapper]:h-14 **:data-[slot=command-input-wrapper]:border-(--s-line) **:data-[slot=command-input-wrapper]:pe-14 [&_[data-slot=command-input-wrapper]>svg]:size-4.5 [&_[data-slot=command-input-wrapper]>svg]:text-(--s-soft)">
        <CommandInput
          aria-label={labels.input}
          placeholder={labels.placeholder}
          enterKeyHint="search"
          onKeyDown={(event) => {
            if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            storeSearch.close();
          }}
          className="text-base/6 text-(--s-foreground) placeholder:text-(--s-soft) [&::-webkit-search-cancel-button]:hidden"
        />
        <DialogClose
          aria-label={labels.close}
          className="absolute inset-e-2 top-2 inline-flex size-10 items-center justify-center rounded-(--s-radius-button) text-(--s-soft) transition-colors hover:bg-(--s-tile) hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
        >
          <XIcon aria-hidden="true" className="size-5" />
        </DialogClose>
      </div>
      <CommandList className="max-h-none min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 transition-opacity empty:hidden aria-busy:opacity-60">
        {trimmed ? (
          <CommandItem
            value="see-all"
            label={labels.seeAll.replace("{query}", trimmed)}
            render={<Link href={resultsHref} tabIndex={-1} />}
            onSelect={() => storeSearch.close()}
            className="flex h-auto min-h-11 items-center gap-3 rounded-(--s-radius-badge) px-2.5 py-2 text-sm/5 text-(--s-foreground) outline-none data-highlighted:bg-(--s-tile)"
          >
            <span className="min-w-0 flex-1 truncate">
              {withQuery(labels.seeAll, trimmed)}
            </span>
            <ArrowRightIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-(--s-soft) rtl:-scale-x-100"
            />
          </CommandItem>
        ) : null}
        {results.length > 0 ? (
          <CommandGroup className="mt-2 flex flex-col">
            <CommandGroupLabel className="px-2.5 pb-1 text-xs/5 text-(--s-soft)">
              {labels.products}
            </CommandGroupLabel>
            {results.map((product) => (
              <CommandItem
                key={product.id}
                value={`product:${product.id}`}
                label={product.name}
                render={<Link href={product.href} tabIndex={-1} />}
                onSelect={() => storeSearch.close()}
                className="flex h-auto items-center gap-3 rounded-(--s-radius-badge) p-2 outline-none data-highlighted:bg-(--s-tile)"
              >
                <span className="relative flex aspect-4/5 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[calc(var(--s-radius-badge)*0.75)] bg-(--s-tile)">
                  {product.imageUrl ? (
                    <Image
                      src={product.imageUrl}
                      alt=""
                      fill
                      sizes="40px"
                      className="object-cover"
                    />
                  ) : (
                    <ImageIcon
                      aria-hidden="true"
                      className="size-4 text-(--s-soft)/50"
                    />
                  )}
                </span>
                <span
                  {...product.textLanguage}
                  className="min-w-0 flex-1 truncate text-sm/5 font-medium text-(--s-foreground)"
                >
                  {product.name}
                </span>
                <span className="shrink-0 text-sm/5 text-(--s-soft) tabular-nums">
                  {product.hasMultiplePrices ? `${labels.fromLabel} ` : null}
                  {product.price}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
      </CommandList>
      <CommandStatus className={status ? "not-sr-only" : undefined}>
        {status ? (
          <p className="px-4 py-6 text-center text-sm/5 wrap-anywhere text-(--s-soft)">
            {withQuery(status, trimmed)}
          </p>
        ) : (
          count.replace("{count}", String(results.length))
        )}
      </CommandStatus>
    </Command>
  );
}
