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
import { CheckIcon } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";

const themes = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

function getInitials(name: string, email: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts.at(-1)?.[0] ?? ""}`.toUpperCase();
  }
  const source = parts[0] || email || "A";
  return source.slice(0, 2).toUpperCase();
}

export function PlatformAccountMenu() {
  const { user } = useUser();
  const clerk = useClerk();
  const { theme, setTheme } = useTheme();

  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const fullName =
    user?.fullName?.trim() ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    email ||
    "Account";
  const initials = getInitials(fullName, email);

  return (
    <Menu>
      <MenuTrigger
        aria-label="Account menu"
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-foreground shadow-[0_0_0_1px_var(--border)] transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 dark:shadow-edge data-open:bg-muted"
      >
        <span aria-hidden="true">{initials}</span>
      </MenuTrigger>
      <MenuContent align="end">
        <div className="flex flex-col px-2 py-1.5">
          <span className="truncate text-[13px] leading-4 font-medium text-foreground">
            {fullName}
          </span>
          {email && email !== fullName ? (
            <span className="truncate text-xs leading-4 text-muted-foreground">
              {email}
            </span>
          ) : null}
        </div>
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
        <MenuItem onSelect={() => clerk.openUserProfile()}>
          Manage account
        </MenuItem>
        <MenuItem onSelect={() => clerk.signOut({ redirectUrl: "/" })}>
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

export function PlatformMobileMenu() {
  return (
    <Menu>
      <MenuTrigger
        aria-label="Open menu"
        className="flex size-8 shrink-0 flex-col justify-center gap-1.25 rounded-md px-2 shadow-[0_0_0_1px_var(--border)] transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 sm:hidden dark:shadow-edge data-open:bg-muted"
      >
        <span aria-hidden="true" className="h-[1.5px] w-full bg-foreground" />
        <span aria-hidden="true" className="h-[1.5px] w-full bg-foreground" />
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem value="sign-in" render={<Link href="/sign-in" />}>
          Sign in
        </MenuItem>
        <MenuItem value="open-store" render={<Link href="/sign-up" />}>
          Open a store
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          value="github"
          render={<a href="https://github.com/sadmann7/skateshop" />}
        >
          GitHub
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
