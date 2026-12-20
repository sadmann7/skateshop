"use client";

import type { searchOwnerStore } from "@skateshop/db/search";

import { canStoreRole, type StoreRole } from "@skateshop/db/store-roles";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandList,
  CommandPage,
  CommandShortcut,
} from "@skateshop/ui/components/command";
import {
  createDialogController,
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { useAsyncOptions } from "@skateshop/ui/hooks/use-async-options";
import { useShortcut, useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { fuzzyScore } from "@skateshop/ui/lib/text-match";
import {
  ArrowUpRightIcon,
  CheckIcon,
  FileTextIcon,
  LayoutListIcon,
  LayoutTemplateIcon,
  LinkIcon,
  MenuIcon,
  MonitorIcon,
  MoonIcon,
  NewspaperIcon,
  PackageIcon,
  PlusIcon,
  ReceiptIcon,
  RepeatIcon,
  RotateCwIcon,
  SearchIcon,
  ShoppingBagIcon,
  SunIcon,
  SunMoonIcon,
  UserIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { confirmLeave } from "@/hooks/use-leave-guard";
import { formatPrice } from "@/lib/format";
import { formatOrderNumber } from "@/lib/orders";

import type { SwitcherStore } from "./store-switcher";

import { OrderStatusDot } from "./orders/order-status-pill";
import { getStoreNavItems, type StoreNavCounts } from "./store-nav";
import { StoreTile } from "./store-tile";

type SearchResults = Awaited<ReturnType<typeof searchOwnerStore>>;
type SearchResult =
  | { kind: "product"; product: SearchResults["products"][number] }
  | { kind: "customer"; customer: SearchResults["customers"][number] }
  | { kind: "order"; order: SearchResults["orders"][number] };

const commandMenu = createDialogController();

function close() {
  commandMenu.close();
}

const pageShortcuts: Record<string, string> = {
  Products: "p",
  Collections: "c",
  Orders: "o",
};

const themes = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

const pageLabels: Record<string, string> = {
  stores: "Switch store",
  theme: "Change theme",
};

const resultPrefix = "result:";

function filterCommands(
  item: { value: string; label: string; keywords?: string[] },
  query: string,
) {
  if (item.value.startsWith(resultPrefix)) return 0.001;
  return Math.max(
    fuzzyScore(item.label, query),
    ...(item.keywords ?? []).map((keyword) => fuzzyScore(keyword, query) * 0.9),
  );
}

async function loadSearchResults(
  slug: string,
  query: string,
  signal: AbortSignal,
): Promise<SearchResult[]> {
  const response = await fetch(
    `/dashboard/${encodeURIComponent(slug)}/search?q=${encodeURIComponent(query)}`,
    { signal },
  );
  if (!response.ok) throw new Error("Couldn't search the store.");
  const results: SearchResults = await response.json();
  return [
    ...results.products.map((product) => ({
      kind: "product" as const,
      product,
    })),
    ...results.customers.map((customer) => ({
      kind: "customer" as const,
      customer,
    })),
    ...results.orders.map((order) => ({ kind: "order" as const, order })),
  ];
}

interface CommandMenuTriggerProps {
  variant: "desktop" | "mobile";
}

export function CommandMenuTrigger({ variant }: CommandMenuTriggerProps) {
  const hint = useShortcutHint("mod+k");

  if (variant === "mobile") {
    return (
      <DialogTrigger
        controller={commandMenu}
        aria-label="Search and run commands"
        className="flex size-8 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <SearchIcon aria-hidden="true" className="size-4" />
      </DialogTrigger>
    );
  }

  return (
    <DialogTrigger
      controller={commandMenu}
      aria-keyshortcuts={hint.ariaKeyshortcuts}
      className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-start text-sm leading-4.5 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-open:bg-muted"
    >
      <SearchIcon aria-hidden="true" className="size-4 shrink-0" />
      <span className="flex-1 truncate">Search</span>
      <kbd
        aria-hidden="true"
        className="flex h-5 items-center rounded-sm px-1 font-sans text-[0.6875rem] leading-none text-muted-foreground ring-1 ring-border ring-inset"
      >
        {hint.text}
      </kbd>
    </DialogTrigger>
  );
}

interface CommandMenuProps {
  currentStore: SwitcherStore;
  stores: SwitcherStore[];
  canCreateStore: boolean;
  storeUrl: string;
  counts: StoreNavCounts;
  role: StoreRole;
}

export function CommandMenu(props: CommandMenuProps) {
  const router = useRouter();
  const content = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const slug = props.currentStore.slug;

  function goTo(path: string) {
    if (confirmLeave()) router.push(`/dashboard/${slug}${path}`);
  }

  function announce(message: string) {
    setAnnouncement("");
    window.setTimeout(() => setAnnouncement(message), 100);
  }

  useShortcut("mod+k", () => commandMenu.open(), {
    description: "Search and run commands",
  });
  useShortcut("mod+k", close, {
    layer: content,
    description: "Close the command menu",
  });
  useShortcut("p", () => goTo("/products"), {
    description: "Go to products",
  });
  useShortcut("c", () => goTo("/collections"), {
    description: "Go to collections",
  });
  useShortcut("o", () => goTo("/orders"), {
    description: "Go to orders",
  });

  return (
    <>
      <Dialog controller={commandMenu}>
        <DialogBackdrop className="bg-black/20 dark:bg-black/50" />
        <DialogContent
          ref={content}
          initialFocus='[data-slot="command-input"]'
          className="fixed inset-x-0 top-3 mx-auto flex w-[calc(100%-1.5rem)] max-w-160 origin-top flex-col overflow-hidden rounded-xl bg-popover shadow-edge-popover transition-[opacity,scale] duration-100 ease-[cubic-bezier(.25,.46,.45,.94)] data-ending-style:scale-98 data-starting-style:scale-98 sm:top-[12svh]"
        >
          <DialogTitle className="sr-only">Command menu</DialogTitle>
          <CommandMenuContent {...props} onAnnounce={announce} />
        </DialogContent>
      </Dialog>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>
    </>
  );
}

interface CommandMenuContentProps extends CommandMenuProps {
  onAnnounce: (message: string) => void;
}

function CommandMenuContent({
  currentStore,
  stores,
  canCreateStore,
  storeUrl,
  counts,
  role,
  onAnnounce,
}: CommandMenuContentProps) {
  const { theme, setTheme } = useTheme();
  const [pages, setPages] = useState<string[]>([]);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const slug = currentStore.slug;
  const search = useAsyncOptions<SearchResult>(
    (query, { signal }) => loadSearchResults(slug, query, signal),
    { debounce: 200, minLength: 2 },
  );
  const navItems = getStoreNavItems(
    slug,
    role,
    currentStore.canAcceptPayments,
    counts,
  );
  const page = pages.at(-1);
  const hasSearchError = search.status === "error";
  const results = hasSearchError ? [] : search.items;
  const products = results.flatMap((result) =>
    result.kind === "product" ? [result.product] : [],
  );
  const customers = results.flatMap((result) =>
    result.kind === "customer" ? [result.customer] : [],
  );
  const orders = results.flatMap((result) =>
    result.kind === "order" ? [result.order] : [],
  );

  async function copyStoreLink() {
    try {
      const shareUrl = new URL(storeUrl, window.location.origin).href;
      await navigator.clipboard.writeText(shareUrl);
      setCopyStatus("copied");
      onAnnounce("Store link copied");
    } catch {
      setCopyStatus("failed");
      onAnnounce("Couldn't copy the store link");
    }
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    close();
  }

  return (
    <Command
      filter={filterCommands}
      status={search.status}
      pages={pages}
      onPagesChange={setPages}
      onQueryChange={(query) => search.setQuery(query)}
    >
      <div className="flex items-center gap-1.5 px-4 pt-3 text-xs leading-4 text-muted-foreground">
        <span className="inline-flex h-6 min-w-0 items-center gap-1.5 rounded-md bg-muted ps-1 pe-2 text-soft-foreground">
          <StoreTile
            name={currentStore.name}
            size="sm"
            className="size-4 rounded-sm text-[0.5625rem]"
          />
          <span className="truncate">{currentStore.name}</span>
        </span>
        {page ? (
          <>
            <span aria-hidden="true">/</span>
            <span className="inline-flex h-6 items-center rounded-md bg-muted px-2 text-soft-foreground">
              {pageLabels[page] ?? page}
            </span>
          </>
        ) : null}
      </div>
      <CommandInput
        aria-label="Search pages, products, orders and customers"
        placeholder={
          page === "stores"
            ? "Switch to store…"
            : page === "theme"
              ? "Change theme to…"
              : "Search this store…"
        }
      />
      <CommandEmpty>
        {(state) =>
          state.empty
            ? state.loading
              ? "Searching…"
              : `No results for “${state.query}”`
            : null
        }
      </CommandEmpty>
      <CommandList>
        <CommandPage>
          <CommandGroup>
            <CommandGroupLabel>Go to</CommandGroupLabel>
            {navItems.map((item) => {
              const shortcut = pageShortcuts[item.label];
              return (
                <CommandItem
                  key={item.href}
                  value={item.href}
                  label={item.label}
                  shortcut={shortcut}
                  render={<Link href={item.href} tabIndex={-1} />}
                  onSelect={close}
                >
                  <CommandItemIcon>
                    <item.icon />
                  </CommandItemIcon>
                  <span className="flex-1 truncate">{item.label}</span>
                  {shortcut ? <CommandShortcut /> : null}
                </CommandItem>
              );
            })}
            {canStoreRole(role, "storefront") ? (
              <>
                <CommandItem
                  value={`/dashboard/${slug}/storefront/home`}
                  label="Home page"
                  keywords={["sections", "storefront", "cover", "layout"]}
                  render={
                    <Link
                      href={`/dashboard/${slug}/storefront/home`}
                      tabIndex={-1}
                    />
                  }
                  onSelect={close}
                >
                  <CommandItemIcon>
                    <LayoutTemplateIcon />
                  </CommandItemIcon>
                  <span className="flex-1 truncate">Home page</span>
                </CommandItem>
                <CommandItem
                  value={`/dashboard/${slug}/storefront/navigation`}
                  label="Navigation"
                  keywords={["menu", "header", "footer", "social", "links"]}
                  render={
                    <Link
                      href={`/dashboard/${slug}/storefront/navigation`}
                      tabIndex={-1}
                    />
                  }
                  onSelect={close}
                >
                  <CommandItemIcon>
                    <MenuIcon />
                  </CommandItemIcon>
                  <span className="flex-1 truncate">Navigation</span>
                </CommandItem>
                <CommandItem
                  value={`/dashboard/${slug}/storefront/pages`}
                  label="Pages"
                  keywords={["about", "shipping", "returns", "content"]}
                  render={
                    <Link
                      href={`/dashboard/${slug}/storefront/pages`}
                      tabIndex={-1}
                    />
                  }
                  onSelect={close}
                >
                  <CommandItemIcon>
                    <FileTextIcon />
                  </CommandItemIcon>
                  <span className="flex-1 truncate">Pages</span>
                </CommandItem>
                <CommandItem
                  value={`/dashboard/${slug}/storefront/blog`}
                  label="Blog"
                  keywords={["posts", "articles", "news", "schedule"]}
                  render={
                    <Link
                      href={`/dashboard/${slug}/storefront/blog`}
                      tabIndex={-1}
                    />
                  }
                  onSelect={close}
                >
                  <CommandItemIcon>
                    <NewspaperIcon />
                  </CommandItemIcon>
                  <span className="flex-1 truncate">Blog</span>
                </CommandItem>
                <CommandItem
                  value={`/dashboard/${slug}/storefront/cart`}
                  label="Cart"
                  keywords={["cart sheet", "add to cart", "storefront"]}
                  render={
                    <Link
                      href={`/dashboard/${slug}/storefront/cart`}
                      tabIndex={-1}
                    />
                  }
                  onSelect={close}
                >
                  <CommandItemIcon>
                    <ShoppingBagIcon />
                  </CommandItemIcon>
                  <span className="flex-1 truncate">Cart</span>
                </CommandItem>
              </>
            ) : null}
          </CommandGroup>
          <CommandGroup>
            <CommandGroupLabel>Actions</CommandGroupLabel>
            <CommandItem
              value="add-product"
              label="Add product"
              keywords={["new", "create"]}
              render={
                <Link href={`/dashboard/${slug}/products/new`} tabIndex={-1} />
              }
              onSelect={close}
            >
              <CommandItemIcon>
                <PlusIcon />
              </CommandItemIcon>
              Add product
            </CommandItem>
            <CommandItem
              value="add-collection"
              label="Add collection"
              keywords={["new", "create"]}
              render={
                <Link
                  href={`/dashboard/${slug}/collections/new`}
                  tabIndex={-1}
                />
              }
              onSelect={close}
            >
              <CommandItemIcon>
                <PlusIcon />
              </CommandItemIcon>
              Add collection
            </CommandItem>
            <CommandItem
              value="view-store"
              label="View store"
              keywords={["open", "storefront", "visit"]}
              render={
                <a
                  href={storeUrl}
                  target="_blank"
                  rel="noreferrer"
                  tabIndex={-1}
                />
              }
              onSelect={close}
            >
              <CommandItemIcon>
                <ArrowUpRightIcon />
              </CommandItemIcon>
              View store
            </CommandItem>
            <CommandItem
              value="copy-store-link"
              label="Copy store link"
              keywords={["share", "url"]}
              onSelect={copyStoreLink}
            >
              <CommandItemIcon>
                {copyStatus === "copied" ? <CheckIcon /> : <LinkIcon />}
              </CommandItemIcon>
              {copyStatus === "copied"
                ? "Link copied"
                : copyStatus === "failed"
                  ? "Couldn't copy link"
                  : "Copy store link"}
            </CommandItem>
            <CommandItem
              value="switch-store"
              label="Switch store…"
              keywords={["change store"]}
              page="stores"
            >
              <CommandItemIcon>
                <RepeatIcon />
              </CommandItemIcon>
              Switch store…
            </CommandItem>
            <CommandItem
              value="change-theme"
              label="Change theme…"
              keywords={["dark", "light", "appearance"]}
              page="theme"
            >
              <CommandItemIcon>
                <SunMoonIcon />
              </CommandItemIcon>
              Change theme…
            </CommandItem>
            <CommandItem
              value="account"
              label="Manage account"
              keywords={["profile", "password", "email", "sessions"]}
              render={<Link href="/account" tabIndex={-1} />}
              onSelect={close}
            >
              <CommandItemIcon>
                <UserIcon />
              </CommandItemIcon>
              Manage account
            </CommandItem>
          </CommandGroup>
          {products.length > 0 ? (
            <CommandGroup>
              <CommandGroupLabel>Products</CommandGroupLabel>
              {products.map((product) => (
                <CommandItem
                  key={product.id}
                  value={`${resultPrefix}product:${product.id}`}
                  label={product.name}
                  render={
                    <Link
                      href={`/dashboard/${slug}/products/${product.id}`}
                      tabIndex={-1}
                    />
                  }
                  onSelect={close}
                >
                  {product.imageUrl ? (
                    <Image
                      src={product.imageUrl}
                      alt=""
                      width={20}
                      height={20}
                      sizes="20px"
                      className="-mx-0.5 size-5 shrink-0 rounded-sm object-cover ring-1 ring-border"
                    />
                  ) : (
                    <span className="-mx-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm bg-muted text-muted-foreground">
                      <PackageIcon aria-hidden="true" className="size-3" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {product.name}
                  </span>
                  {product.matchedSku ? (
                    <span
                      dir="ltr"
                      className="max-w-2/5 min-w-0 truncate font-mono text-xs text-muted-foreground"
                    >
                      {product.matchedSku}
                    </span>
                  ) : null}
                  {product.status !== "active" ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {product.status === "draft" ? "Draft" : "Archived"}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {orders.length > 0 ? (
            <CommandGroup>
              <CommandGroupLabel>Orders</CommandGroupLabel>
              {orders.map((order) => (
                <CommandItem
                  key={order.id}
                  value={`${resultPrefix}order:${order.id}`}
                  label={formatOrderNumber(order.id)}
                  render={
                    <Link
                      href={`/dashboard/${slug}/orders/${order.id}`}
                      tabIndex={-1}
                    />
                  }
                  onSelect={close}
                >
                  <CommandItemIcon>
                    <ReceiptIcon />
                  </CommandItemIcon>
                  <span dir="ltr" className="shrink-0 font-mono text-xs">
                    {formatOrderNumber(order.id)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {order.email}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatPrice(order.total, order.currency, "en")}
                  </span>
                  <OrderStatusDot status={order.status} />
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {customers.length > 0 ? (
            <CommandGroup>
              <CommandGroupLabel>Customers</CommandGroupLabel>
              {customers.map((customer) => (
                <CommandItem
                  key={customer.id}
                  value={`${resultPrefix}customer:${customer.id}`}
                  label={customer.name ?? customer.email}
                  render={
                    <Link
                      href={`/dashboard/${slug}/customers/${customer.id}`}
                      tabIndex={-1}
                    />
                  }
                  onSelect={close}
                >
                  <CommandItemIcon>
                    <UserIcon />
                  </CommandItemIcon>
                  {customer.name ? (
                    <span dir="auto" className="max-w-1/2 min-w-0 truncate">
                      {customer.name}
                    </span>
                  ) : null}
                  <span
                    dir="ltr"
                    className={
                      customer.name
                        ? "min-w-0 flex-1 truncate text-muted-foreground"
                        : "min-w-0 flex-1 truncate"
                    }
                  >
                    {customer.email}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {hasSearchError ? (
            <CommandItem
              value={`${resultPrefix}retry`}
              label="Retry search"
              onSelect={(event) => {
                event.preventDefault();
                search.reload();
              }}
            >
              <CommandItemIcon>
                <RotateCwIcon />
              </CommandItemIcon>
              <span className="flex-1">Retry search</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                Couldn&apos;t search this store
              </span>
            </CommandItem>
          ) : null}
        </CommandPage>
        <CommandPage value="stores">
          {stores.map((store) => {
            const isCurrent = store.slug === slug;
            return (
              <CommandItem
                key={store.id}
                value={`store:${store.slug}`}
                label={store.name}
                render={
                  <Link href={`/dashboard/${store.slug}`} tabIndex={-1} />
                }
                onSelect={close}
              >
                <StoreTile
                  name={store.name}
                  size="sm"
                  className="-mx-0.5 size-5"
                />
                <span className="min-w-0 flex-1 truncate">{store.name}</span>
                {isCurrent ? (
                  <>
                    <CheckIcon aria-hidden="true" className="text-foreground" />
                    <span className="sr-only">Current store</span>
                  </>
                ) : null}
              </CommandItem>
            );
          })}
          <CommandItem
            value="all-stores"
            label="All stores"
            render={<Link href="/dashboard" tabIndex={-1} />}
            onSelect={close}
          >
            <CommandItemIcon>
              <LayoutListIcon />
            </CommandItemIcon>
            All stores
          </CommandItem>
          {canCreateStore ? (
            <CommandItem
              value="create-store"
              label="Create a store"
              render={<Link href="/dashboard/new" tabIndex={-1} />}
              onSelect={close}
            >
              <CommandItemIcon>
                <PlusIcon />
              </CommandItemIcon>
              Create a store
            </CommandItem>
          ) : null}
        </CommandPage>
        <CommandPage value="theme">
          {themes.map((option) => (
            <CommandItem
              key={option.value}
              value={`theme:${option.value}`}
              label={option.label}
              onSelect={() => {
                setTheme(option.value);
                close();
              }}
            >
              <CommandItemIcon>
                <option.icon />
              </CommandItemIcon>
              <span className="flex-1">{option.label}</span>
              {(theme ?? "system") === option.value ? (
                <>
                  <CheckIcon aria-hidden="true" className="text-foreground" />
                  <span className="sr-only">Current theme</span>
                </>
              ) : null}
            </CommandItem>
          ))}
        </CommandPage>
      </CommandList>
    </Command>
  );
}
