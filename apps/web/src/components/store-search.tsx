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
import { Skeleton } from "@skateshop/ui/components/skeleton";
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
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useDelayedFlag } from "@/hooks/use-delayed-flag";
import { getNameDirection, type getTextLanguage } from "@/lib/locales";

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
  loading: string;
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
const loadingDelay = 150;
const skeletonMinDuration = 300;
const skeletonNameWidths = ["w-3/5", "w-2/5", "w-1/2"];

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
  const [before, after] = message.split("{query}");
  if (after === undefined) return message;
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
  const warmup = useRef<AbortController | null>(null);

  useEffect(() => () => warmup.current?.abort(), []);

  function warmSuggestions() {
    if (warmup.current) return;
    warmup.current = new AbortController();
    loadSuggestions(suggestionsUrl, "", warmup.current.signal).catch(() => {});
  }

  return (
    <Dialog
      controller={storeSearch}
      onOpenChange={(open) => {
        if (open) warmSuggestions();
      }}
    >
      <Tooltip type="label" shortcut={shortcut}>
        <TooltipTrigger
          render={
            <DialogTrigger
              shortcut={shortcut}
              onPointerEnter={warmSuggestions}
              onFocus={warmSuggestions}
              className="inline-flex size-10 items-center justify-center rounded-(--s-radius-button) text-(--s-header-fg) transition-colors hover:bg-(--s-header-hover) focus-visible:ring-2 focus-visible:ring-(--s-header-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none"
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
                className="px-1 font-sans text-background/70"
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
  const [requestedQuery, setRequestedQuery] = useState("");
  const search = useAsyncOptions<SearchSuggestion>(
    (text, { signal }) => {
      setRequestedQuery(text);
      return loadSuggestions(suggestionsUrl, text, signal);
    },
    { debounce: 150, minLength: 1 },
  );
  const trimmed = query.trim();
  const results = search.status === "error" ? [] : search.items;
  const isLoading = trimmed !== "" && search.status === "loading";
  // The hook reports loading through its debounce too, so the delay starts once the request does.
  const isFetching = isLoading && requestedQuery === trimmed;
  const hasSkeletons =
    useDelayedFlag(isFetching && results.length === 0, {
      isHeld: isLoading && results.length === 0,
      delay: loadingDelay,
      minDuration: skeletonMinDuration,
    }) && trimmed !== "";
  const isRefreshing = useDelayedFlag(isFetching && results.length > 0, {
    isHeld: isLoading && results.length > 0,
    delay: loadingDelay,
  });
  const resultsHref = `${searchHref}?${new URLSearchParams({ q: trimmed })}`;

  let status = "";
  if (trimmed === "") status = labels.prompt;
  else if (search.status === "error") status = labels.error;
  else if (!isLoading && !hasSkeletons && results.length === 0)
    status = labels.noResults;
  let announcement = "";
  if (hasSkeletons || isRefreshing) announcement = labels.loading;
  else if (!isLoading) {
    const count = results.length === 1 ? labels.resultsOne : labels.resultsMany;
    announcement = count.replace("{count}", String(results.length));
  }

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
      <CommandList
        data-refreshing={isRefreshing || undefined}
        className="group/list max-h-none min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 empty:hidden"
      >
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
        {hasSkeletons ? (
          <div aria-hidden="true" className="mt-2 flex flex-col">
            <div className="flex h-7 items-center px-2.5 pb-1">
              <Skeleton className="h-3.5 w-16 rounded-sm bg-(--s-tile)" />
            </div>
            {skeletonNameWidths.map((width) => (
              <div
                key={width}
                data-slot="search-skeleton"
                className="flex items-center gap-3 p-2"
              >
                <Skeleton className="aspect-4/5 w-10 shrink-0 rounded-[calc(var(--s-radius-badge)*0.75)] bg-(--s-tile)" />
                <Skeleton className={`h-4 rounded-sm bg-(--s-tile) ${width}`} />
                <Skeleton className="ms-auto h-4 w-14 shrink-0 rounded-sm bg-(--s-tile)" />
              </div>
            ))}
          </div>
        ) : results.length > 0 ? (
          <CommandGroup className="mt-2 flex flex-col transition-opacity group-data-refreshing/list:opacity-60">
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
                  dir={getNameDirection(product.name)}
                  className="min-w-0 truncate text-sm/5 font-medium text-(--s-foreground)"
                >
                  {product.name}
                </span>
                <span className="ms-auto shrink-0 text-sm/5 text-(--s-soft) tabular-nums">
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
          announcement
        )}
      </CommandStatus>
    </Command>
  );
}
