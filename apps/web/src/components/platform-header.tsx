import { Show } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";

import { LogoMark } from "@/components/logo-mark";
import { PlatformAccountMenu } from "@/components/platform-account-menu";

export function PlatformHeader() {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-sm text-xl font-extrabold tracking-[-0.035em] font-stretch-expanded focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <LogoMark className="size-6" />
          skateshop
        </Link>
        <nav aria-label="Account" className="flex items-center gap-5">
          <Show when="signed-in">
            <Link
              href="/dashboard"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Dashboard
            </Link>
            <div className="flex size-7 items-center justify-center">
              <PlatformAccountMenu />
            </div>
          </Show>
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
            <Button render={<Link href="/sign-in" />}>Get started</Button>
          </Show>
        </nav>
      </div>
    </header>
  );
}
