import { Show, UserButton } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";

export default function Page() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="flex max-w-md flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Skateshop</h1>
        <p className="text-muted-foreground">
          Open source multi-store commerce, being rebuilt from scratch. Every
          store gets its own subdomain and its own Stripe account.
        </p>
      </div>
      <Show when="signed-out">
        <Button render={<Link href="/sign-in" />}>Sign in</Button>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </main>
  );
}
