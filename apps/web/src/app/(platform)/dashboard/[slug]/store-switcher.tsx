"use client";

import { canStoreRole, type StoreRole } from "@skateshop/db/store-roles";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { cn } from "@skateshop/ui/lib/utils";
import {
  CheckIcon,
  ChevronsUpDownIcon,
  LayoutListIcon,
  PlusIcon,
} from "lucide-react";
import Link from "next/link";

import { StoreTile } from "@/components/store-tile";

export interface SwitcherStore {
  id: string;
  slug: string;
  name: string;
  canAcceptPayments: boolean;
  logo: string | null;
  accentColor: string | null;
  role: StoreRole;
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
  return (
    <Menu>
      {variant === "desktop" ? (
        <MenuTrigger
          aria-label={`${currentStore.name} ${currentHost}, switch store`}
          className="flex h-12 w-full items-center gap-2.5 rounded-[10px] px-2 text-start transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-open:bg-muted"
        >
          <StoreTile store={currentStore} size="md" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-sm leading-4.5 font-semibold text-foreground">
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
          aria-label={`${currentStore.name}, switch store`}
          className="flex min-w-0 items-center gap-2 rounded-lg py-1 pe-1.5 text-start transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-open:bg-muted"
        >
          <StoreTile store={currentStore} size="sm" />
          <span className="truncate text-[0.9375rem] leading-4.5 font-semibold text-foreground">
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
                <StoreTile store={store} size="sm" />
                <span className="min-w-0 flex-1 truncate">{store.name}</span>
                {isCurrent ? (
                  <CheckIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-foreground"
                  />
                ) : !store.canAcceptPayments ? (
                  <span className="shrink-0 text-xs text-amber-800 dark:text-warning">
                    {canStoreRole(store.role, "payments")
                      ? "Set up payments"
                      : "Payments not set up"}
                  </span>
                ) : null}
              </MenuItem>
            );
          })}
        </MenuGroup>
        <MenuSeparator />
        <MenuItem
          value="all-stores"
          label="All stores"
          render={<Link href="/dashboard" onClick={onSelect} />}
          className="h-10 gap-2.5"
        >
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center text-muted-foreground"
          >
            <LayoutListIcon className="size-4" />
          </span>
          <span className="flex-1">All stores</span>
        </MenuItem>
        {canCreateStore ? (
          <MenuItem
            value="create-store"
            label="Create a store"
            render={<Link href="/dashboard/new" onClick={onSelect} />}
            className="h-10 gap-2.5"
          >
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-md border border-dashed border-neutral-500 text-muted-foreground"
            >
              <PlusIcon className="size-3.5" />
            </span>
            <span>Create a store</span>
          </MenuItem>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
