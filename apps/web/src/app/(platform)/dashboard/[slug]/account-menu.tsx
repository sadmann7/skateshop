"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import {
  Menu,
  MenuContent,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import {
  CheckIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  StoreIcon,
  UserIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";

import { AccountAvatar } from "@/components/account-avatar";
import { getAccountSummary, hasDistinctAccountEmail } from "@/lib/account";

import type { DashboardAccount } from "./dashboard-shell";

const themes = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

interface AccountMenuProps {
  account: DashboardAccount;
  onManageAccount?: () => void;
}

export function AccountMenu({ account, onManageAccount }: AccountMenuProps) {
  const { isLoaded, user } = useUser();
  const { theme, setTheme } = useTheme();
  const clerk = useClerk();
  const resolved =
    isLoaded && user
      ? getAccountSummary(user)
      : { ...account, imageUrl: account.imageUrl ?? null };

  return (
    <Menu>
      <MenuTrigger className="flex h-11 w-full min-w-0 items-center gap-2.5 rounded-md px-2 text-start transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-open:bg-muted">
        <AccountAvatar
          initials={resolved.initials}
          imageUrl={resolved.imageUrl}
          size="sm"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[0.8125rem] leading-4 font-medium text-foreground">
            {resolved.name}
          </span>
          {hasDistinctAccountEmail(resolved) ? (
            <span
              dir="ltr"
              className="truncate text-xs leading-4 text-muted-foreground"
            >
              {resolved.email}
            </span>
          ) : null}
        </span>
        <ChevronsUpDownIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
      </MenuTrigger>
      <MenuContent side="top" className="w-(--anchor-width)">
        <MenuRadioGroup
          name="theme"
          value={theme ?? "system"}
          onValueChange={(value) => setTheme(value)}
        >
          <MenuGroupLabel>Theme</MenuGroupLabel>
          {themes.map((option) => (
            <MenuRadioItem key={option.value} value={option.value}>
              {option.label}
              <MenuItemIndicator>
                <CheckIcon aria-hidden="true" />
              </MenuItemIndicator>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem
          render={<Link href="/dashboard" />}
          onSelect={onManageAccount}
        >
          <StoreIcon aria-hidden="true" className="text-muted-foreground" />
          Your stores
        </MenuItem>
        <MenuItem
          onSelect={() => {
            onManageAccount?.();
            clerk.openUserProfile();
          }}
        >
          <UserIcon aria-hidden="true" className="text-muted-foreground" />
          Manage account
        </MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={() => clerk.signOut({ redirectUrl: "/" })}>
          <LogOutIcon aria-hidden="true" className="text-muted-foreground" />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
