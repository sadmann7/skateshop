"use client";

import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { cn } from "@skateshop/ui/lib/utils";
import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import Link from "next/link";

import { StoreTile } from "./store-tile";

export interface SwitcherStore {
  id: string;
  slug: string;
  name: string;
  canAcceptPayments: boolean;
}

interface StoreSwitcherProps {
  currentStore: SwitcherStore;
  currentHost: string;
  stores: SwitcherStore[];
  canCreateStore: boolean;
  variant: "desktop" | "mobile";
  onSelect?: () => void;
}

export function StoreSwitcher({
  currentStore,
  currentHost,
  stores,
  canCreateStore,
  variant,
  onSelect,
}: StoreSwitcherProps) {
  const allStoresShortcut = useShortcutHint("mod+k");

  return (
    <Menu>
      {variant === "desktop" ? (
        <MenuTrigger
          aria-label={`Switch store, currently ${currentStore.name}`}
          className="flex h-12 w-full items-center gap-2.5 rounded-[10px] px-2 text-start transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-open:bg-muted"
        >
          <StoreTile name={currentStore.name} size="md" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-sm leading-[1.125rem] font-semibold text-foreground">
              {currentStore.name}
            </span>
            <span
              dir="ltr"
              className="truncate font-mono text-[0.6875rem] leading-3.5 text-muted-foreground"
            >
              {currentHost}
            </span>
          </span>
          <ChevronsUpDownIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
        </MenuTrigger>
      ) : (
        <MenuTrigger
          aria-label={`Switch store, currently ${currentStore.name}`}
          className="flex min-w-0 items-center gap-2 rounded-lg py-1 pe-1.5 text-start transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-open:bg-muted"
        >
          <StoreTile name={currentStore.name} size="sm" />
          <span className="truncate text-[0.9375rem] leading-[1.125rem] font-semibold text-foreground">
            {currentStore.name}
          </span>
          <ChevronsUpDownIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
        </MenuTrigger>
      )}
      <MenuContent
        align="start"
        sideOffset={6}
        className={
          variant === "desktop" ? "w-(--anchor-width) min-w-60" : "min-w-64"
        }
      >
        <MenuGroup>
          <MenuGroupLabel>Your stores</MenuGroupLabel>
          {stores.map((store) => {
            const isCurrent = store.slug === currentStore.slug;
            return (
              <MenuItem
                key={store.id}
                value={store.slug}
                label={store.name}
                render={
                  <Link href={`/dashboard/${store.slug}`} onClick={onSelect} />
                }
                className={cn("h-10 gap-2.5", isCurrent && "bg-muted")}
              >
                <StoreTile name={store.name} size="sm" />
                <span className="min-w-0 flex-1 truncate">{store.name}</span>
                {isCurrent ? (
                  <CheckIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-foreground"
                  />
                ) : !store.canAcceptPayments ? (
                  <span className="shrink-0 text-xs text-amber-800 dark:text-warning">
                    Set up payments
                  </span>
                ) : null}
              </MenuItem>
            );
          })}
        </MenuGroup>
        <MenuSeparator />
        {canCreateStore ? (
          <MenuItem
            value="create-store"
            label="Create a store"
            render={<Link href="/dashboard/new" onClick={onSelect} />}
            className="h-10 gap-2.5"
          >
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-md border border-dashed border-ring text-muted-foreground"
            >
              <PlusIcon className="size-3.5" />
            </span>
            <span>Create a store</span>
          </MenuItem>
        ) : null}
        <MenuItem
          value="all-stores"
          label="All stores"
          aria-keyshortcuts={allStoresShortcut.ariaKeyshortcuts}
          render={<Link href="/dashboard" onClick={onSelect} />}
          className="h-10 gap-2.5"
        >
          <span aria-hidden="true" className="size-6 shrink-0" />
          <span className="flex-1">All stores</span>
          <kbd
            aria-hidden="true"
            className="font-mono text-xs text-muted-foreground"
          >
            {allStoresShortcut.text}
          </kbd>
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
