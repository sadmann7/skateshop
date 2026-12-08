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
import { CheckIcon, LogOutIcon, StoreIcon, UserIcon } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";

import { AccountAvatar } from "@/components/account-avatar";
import { getAccountSummary, hasDistinctAccountEmail } from "@/lib/account";

const themes = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export function PlatformAccountMenu() {
  const { isLoaded, user } = useUser();
  const clerk = useClerk();
  const { theme, setTheme } = useTheme();

  if (!isLoaded) {
    return (
      <span aria-hidden="true" className="block size-7 rounded-full bg-muted" />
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
        <MenuItem onSelect={() => clerk.openUserProfile()}>
          <UserIcon aria-hidden="true" className="text-muted-foreground" />
          Manage account
        </MenuItem>
        <MenuSeparator />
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
        <MenuItem onSelect={() => clerk.signOut({ redirectUrl: "/" })}>
          <LogOutIcon aria-hidden="true" className="text-muted-foreground" />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
