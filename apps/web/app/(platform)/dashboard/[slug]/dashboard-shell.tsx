"use client";

import type * as React from "react";

import { SignOutButton, UserButton } from "@clerk/nextjs";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { useShortcut } from "@skateshop/ui/hooks/use-shortcut";
import { ArrowUpRightIcon, XIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { StoreNav, type StoreNavCounts } from "./store-nav";
import { StoreSwitcher, type SwitcherStore } from "./store-switcher";

export interface DashboardAccount {
  name: string;
  email: string;
  initials: string;
}

interface DashboardShellProps {
  currentStore: SwitcherStore;
  stores: SwitcherStore[];
  canCreateStore: boolean;
  storeUrl: string;
  storeHost: string;
  counts: StoreNavCounts;
  account: DashboardAccount;
  children: React.ReactNode;
}

interface MobileNavDialogProps {
  currentStore: SwitcherStore;
  stores: SwitcherStore[];
  canCreateStore: boolean;
  storeUrl: string;
  storeHost: string;
  counts: StoreNavCounts;
  account: DashboardAccount;
}

function MobileNavDialog({
  currentStore,
  stores,
  canCreateStore,
  storeUrl,
  storeHost,
  counts,
  account,
}: MobileNavDialogProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 48rem)");
    function onChange(event: MediaQueryListEvent) {
      if (event.matches) setIsOpen(false);
    }
    desktopQuery.addEventListener("change", onChange);
    return () => desktopQuery.removeEventListener("change", onChange);
  }, []);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger
        aria-label="Open menu"
        className="flex size-8 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className="size-4 fill-current"
        >
          <rect x="2" y="5" width="12" height="1.5" rx="0.75" />
          <rect x="2" y="9.5" width="12" height="1.5" rx="0.75" />
        </svg>
      </DialogTrigger>
      <DialogContent className="fixed inset-0 flex h-dvh w-full flex-col bg-background">
        <DialogTitle className="sr-only">
          {currentStore.name} navigation
        </DialogTitle>
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-background ps-4 pe-3">
          <StoreSwitcher
            currentStore={currentStore}
            currentHost={storeHost}
            stores={stores}
            canCreateStore={canCreateStore}
            variant="mobile"
            onSelect={() => setIsOpen(false)}
          />
          <DialogClose
            aria-label="Close menu"
            className="flex size-8 items-center justify-center rounded-lg bg-muted text-foreground transition-colors hover:bg-muted/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </DialogClose>
        </div>
        <div className="flex flex-1 flex-col justify-between overflow-y-auto bg-card px-3 pt-3 pb-5">
          <div className="flex flex-col">
            <StoreNav
              slug={currentStore.slug}
              canAcceptPayments={currentStore.canAcceptPayments}
              counts={counts}
              variant="mobile"
              onNavigate={() => setIsOpen(false)}
            />
            <div className="my-2 h-px bg-border" />
            <a
              href={storeUrl}
              onClick={() => setIsOpen(false)}
              className="flex h-11 items-center justify-between gap-3 rounded-[10px] px-3 text-base leading-5 text-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span>View store</span>
              <span
                dir="ltr"
                className="inline-flex min-w-0 items-center gap-1 font-mono text-xs leading-4 text-muted-foreground"
              >
                <span className="truncate">{storeHost}</span>
                <ArrowUpRightIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                />
              </span>
            </a>
          </div>
          <div className="flex items-center gap-2.5 border-t border-border px-3 pt-3">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground"
            >
              {account.initials}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm leading-[1.125rem] font-medium text-foreground">
                {account.name}
              </span>
              {account.email ? (
                <span className="truncate text-xs leading-4 text-muted-foreground">
                  {account.email}
                </span>
              ) : null}
            </div>
            <SignOutButton redirectUrl="/">
              <button
                type="button"
                className="shrink-0 rounded-md px-2 py-1 text-[0.8125rem] leading-4 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                Sign out
              </button>
            </SignOutButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DashboardShell({
  currentStore,
  stores,
  canCreateStore,
  storeUrl,
  storeHost,
  counts,
  account,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  useShortcut(
    "mod+k",
    () => {
      router.push("/dashboard");
    },
    { allowInInput: false, description: "All stores" },
  );

  return (
    <div className="flex min-h-svh flex-col bg-background md:flex-row">
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-e border-border bg-card p-3 md:sticky md:top-0 md:flex md:h-svh">
        <div className="flex flex-col gap-4">
          <StoreSwitcher
            currentStore={currentStore}
            currentHost={storeHost}
            stores={stores}
            canCreateStore={canCreateStore}
            variant="desktop"
          />
          <StoreNav
            slug={currentStore.slug}
            canAcceptPayments={currentStore.canAcceptPayments}
            counts={counts}
          />
        </div>
        <div className="flex h-11 items-center gap-2.5 px-2">
          <div className="flex size-7 shrink-0 items-center justify-center">
            <UserButton />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[0.8125rem] leading-4 font-medium text-foreground">
              {account.name}
            </span>
            {account.email ? (
              <span className="truncate text-xs leading-4 text-muted-foreground">
                {account.email}
              </span>
            ) : null}
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background ps-4 pe-3 md:hidden">
        <StoreSwitcher
          currentStore={currentStore}
          currentHost={storeHost}
          stores={stores}
          canCreateStore={canCreateStore}
          variant="mobile"
        />
        <MobileNavDialog
          key={pathname}
          currentStore={currentStore}
          stores={stores}
          canCreateStore={canCreateStore}
          storeUrl={storeUrl}
          storeHost={storeHost}
          counts={counts}
          account={account}
        />
      </header>

      <div className="min-w-0 flex-1 px-4 py-5 sm:px-6 md:px-10 md:py-7">
        {children}
      </div>
    </div>
  );
}
