"use client";

import type { StoreRole } from "@skateshop/db/store-roles";
import type * as React from "react";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useState } from "react";

import { Wordmark } from "@/components/wordmark";

import { AccountMenu } from "./account-menu";
import { StoreNav, type StoreNavCounts } from "./store-nav";
import { StoreSwitcher, type SwitcherStore } from "./store-switcher";

export interface DashboardAccount {
  name: string;
  email: string;
  initials: string;
  imageUrl?: string | null;
}

interface DashboardShellProps {
  sidebar: React.ReactNode;
  account: React.ReactNode;
  mobileHeader: React.ReactNode;
  commandMenu: React.ReactNode;
  children: React.ReactNode;
}

interface MobileNavDialogProps {
  currentStore: SwitcherStore;
  stores: SwitcherStore[];
  canCreateStore: boolean;
  storeUrl: string;
  storeHost: string;
  counts: StoreNavCounts;
  role: StoreRole;
  account: DashboardAccount;
}

interface HomeLinkProps {
  className: string;
  onClick?: () => void;
}

function HomeLink({ className, onClick }: HomeLinkProps) {
  return (
    <Link
      href="/"
      onClick={onClick}
      aria-label="skateshop"
      className={cn(
        "w-fit items-center rounded-sm px-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}
    >
      <Wordmark />
    </Link>
  );
}

function MobileNavDialog({
  currentStore,
  stores,
  canCreateStore,
  storeUrl,
  storeHost,
  counts,
  role,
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
              role={role}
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
          <div className="border-t border-border pt-3">
            <AccountMenu
              account={account}
              onManageAccount={() => setIsOpen(false)}
            />
            <HomeLink className="flex h-11" onClick={() => setIsOpen(false)} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MobileNav(props: MobileNavDialogProps) {
  const pathname = usePathname();
  return <MobileNavDialog key={pathname} {...props} />;
}

export function DashboardShell({
  sidebar,
  account,
  mobileHeader,
  commandMenu,
  children,
}: DashboardShellProps) {
  const segment = useSelectedLayoutSegment();

  if (segment === "storefront") {
    return (
      <div
        id={MAIN_CONTENT_ID}
        className="flex min-h-svh flex-col bg-background"
      >
        {children}
        {commandMenu}
      </div>
    );
  }

  return (
    <div className="flex min-h-svh flex-col bg-background md:flex-row">
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-e border-border bg-card p-3 md:sticky md:top-0 md:flex md:h-svh">
        <div className="-mx-3 -mt-3 flex min-h-0 flex-col gap-4 overflow-y-auto p-3 *:shrink-0">
          {sidebar}
        </div>
        <HomeLink className="mt-auto mb-2 hidden h-7 shrink-0 [@media(min-height:44rem)]:flex" />
        <div className="shrink-0">{account}</div>
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background ps-4 pe-3 md:hidden">
        {mobileHeader}
      </header>

      <div
        id={MAIN_CONTENT_ID}
        className="min-w-0 flex-1 overflow-y-clip px-4 py-5 sm:px-6 md:px-10 md:py-7"
      >
        {children}
      </div>
      {commandMenu}
    </div>
  );
}
