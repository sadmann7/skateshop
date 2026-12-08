"use client";

import { useClerk } from "@clerk/nextjs";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { ChevronsUpDownIcon } from "lucide-react";

import type { DashboardAccount } from "./dashboard-shell";

import { ThemeToggle } from "./theme-toggle";

interface AccountMenuProps {
  account: DashboardAccount;
  onManageAccount?: () => void;
}

export function AccountMenu({ account, onManageAccount }: AccountMenuProps) {
  const clerk = useClerk();

  return (
    <Menu>
      <MenuTrigger className="flex h-11 w-full min-w-0 items-center gap-2.5 rounded-md px-2 text-start transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-open:bg-muted">
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-foreground"
        >
          {account.initials}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[0.8125rem] leading-4 font-medium text-foreground">
            {account.name}
          </span>
          {account.email ? (
            <span className="truncate text-xs leading-4 text-muted-foreground">
              {account.email}
            </span>
          ) : null}
        </span>
        <ChevronsUpDownIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
      </MenuTrigger>
      <MenuContent side="top" className="w-(--anchor-width)">
        <ThemeToggle />
        <MenuSeparator />
        <MenuItem
          onSelect={() => {
            onManageAccount?.();
            clerk.openUserProfile();
          }}
        >
          Manage account
        </MenuItem>
        <MenuItem onSelect={() => clerk.signOut({ redirectUrl: "/" })}>
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
