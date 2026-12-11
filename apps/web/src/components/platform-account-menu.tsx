"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { LogOutIcon, StoreIcon, UserIcon } from "lucide-react";
import Link from "next/link";

import { ThemeToggle } from "@/app/(platform)/dashboard/[slug]/theme-toggle";
import { AccountAvatar } from "@/components/account-avatar";
import { getAccountSummary, hasDistinctAccountEmail } from "@/lib/account";

export function PlatformAccountMenu() {
  const { isLoaded, user } = useUser();
  const clerk = useClerk();

  if (!isLoaded) {
    return (
      <span
        aria-hidden="true"
        className="block size-7 rounded-full bg-muted motion-safe:animate-pulse"
      />
    );
  }

  if (!user) return null;

  const account = getAccountSummary(user);

  return (
    <Menu>
      <MenuTrigger
        aria-label={`Account menu, ${account.name}`}
        className="flex size-7 items-center justify-center rounded-full transition-shadow outline-none hover:ring-2 hover:ring-border focus-visible:ring-3 focus-visible:ring-ring/50 data-open:ring-2 data-open:ring-ring/40"
      >
        <AccountAvatar
          initials={account.initials}
          imageUrl={account.imageUrl}
          size="sm"
        />
      </MenuTrigger>
      <MenuContent side="bottom" align="end" sideOffset={8} className="w-60">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <AccountAvatar
            initials={account.initials}
            imageUrl={account.imageUrl}
            size="md"
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm leading-4.5 font-medium text-foreground">
              {account.name}
            </span>
            {hasDistinctAccountEmail(account) ? (
              <span
                dir="ltr"
                className="truncate text-xs leading-4 text-muted-foreground"
              >
                {account.email}
              </span>
            ) : null}
          </div>
        </div>
        <MenuSeparator />
        <MenuItem render={<Link href="/dashboard" />}>
          <StoreIcon aria-hidden="true" className="text-muted-foreground" />
          Your stores
        </MenuItem>
        <MenuItem render={<Link href="/account" />}>
          <UserIcon aria-hidden="true" className="text-muted-foreground" />
          Manage account
        </MenuItem>
        <MenuSeparator />
        <ThemeToggle />
        <MenuSeparator />
        <MenuItem onSelect={() => clerk.signOut({ redirectUrl: "/" })}>
          <LogOutIcon aria-hidden="true" className="text-muted-foreground" />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
