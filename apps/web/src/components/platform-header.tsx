import { Show } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";

import { LogoMark } from "@/components/logo-mark";
import {
  PlatformAccountMenu,
  PlatformMobileMenu,
} from "@/components/platform-account-menu";

export function PlatformHeader({
  variant = "default",
}: {
  variant?: "default" | "landing";
}) {
  const isLanding = variant === "landing";

  return (
    <header
      className={
        isLanding
          ? "sticky top-0 z-20 bg-background/85 backdrop-blur-md"
          : "sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md"
      }
    >
      <div
        className={
          isLanding
            ? "mx-auto flex h-14 max-w-360 items-center justify-between gap-4 px-4 sm:h-16 sm:px-6"
            : "mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6"
        }
      >
        <Link
          href="/"
          className="flex items-center gap-2 rounded-sm text-[17px] leading-6 font-medium tracking-[-0.03em] text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:text-lg"
        >
          <LogoMark className="size-5.5 sm:size-6" />
          skateshop
        </Link>
        <nav aria-label="Account" className="flex items-center gap-2">
          <Show when="signed-in">
            <Button
              size="sm"
              variant="outline"
              className="border-0 bg-card text-sm text-foreground shadow-edge hover:bg-muted active:translate-y-0 dark:bg-card dark:hover:bg-muted"
              render={<Link href="/dashboard" />}
            >
              Dashboard
            </Button>
            <PlatformAccountMenu />
          </Show>
          <Show when="signed-out">
            <Button
              size="sm"
              variant="outline"
              className="hidden border-0 bg-card text-sm text-foreground shadow-edge hover:bg-muted active:translate-y-0 sm:inline-flex dark:bg-card dark:hover:bg-muted"
              render={<Link href="/sign-in" />}
            >
              Sign in
            </Button>
            <Button
              size="sm"
              className="text-sm active:translate-y-0"
              render={<Link href="/sign-up" />}
            >
              Get started
            </Button>
            <PlatformMobileMenu />
          </Show>
        </nav>
      </div>
    </header>
  );
}
