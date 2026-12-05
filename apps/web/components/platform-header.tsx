import { Show, UserButton } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";

export function PlatformHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-6">
        <Link href="/" className="font-semibold tracking-tight">
          Skateshop
        </Link>
        <nav aria-label="Account" className="flex items-center gap-4">
          <Show when="signed-in">
            <Link
              href="/dashboard"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Dashboard
            </Link>
            <div className="flex size-7 items-center justify-center">
              <UserButton />
            </div>
          </Show>
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
            <Button size="sm" render={<Link href="/sign-up" />}>
              Get started
            </Button>
          </Show>
        </nav>
      </div>
    </header>
  );
}
