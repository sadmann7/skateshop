import { Show } from "@clerk/nextjs";
import { listStoresBySlugs } from "@skateshop/db/storefront";
import { Button } from "@skateshop/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";

import { getDb } from "@/lib/db";
import { demoStoreSlugs } from "@/lib/site";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

export default async function Page() {
  const host = (await headers()).get("host") ?? "";
  const stores = await listStoresBySlugs(getDb(), demoStoreSlugs);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-14 px-6 py-16">
      <section className="flex max-w-xl flex-col gap-5">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Open a store on its own subdomain, in its own languages
        </h1>
        <p className="text-pretty text-muted-foreground">
          Skateshop is open source multi-store commerce. Each store sells
          through its own Stripe account and takes guest checkout. It is being
          rebuilt from scratch.
        </p>
        <div className="flex flex-wrap gap-3">
          <Show when="signed-out">
            <Button size="lg" render={<Link href="/sign-up" />}>
              Get started
            </Button>
          </Show>
          <Show when="signed-in">
            <Button size="lg" render={<Link href="/dashboard" />}>
              Go to your stores
            </Button>
          </Show>
          <Button
            size="lg"
            variant="outline"
            render={<a href="https://github.com/sadmann7/skateshop" />}
          >
            View on GitHub
          </Button>
        </div>
      </section>
      {stores.length > 0 && (
        <section aria-labelledby="demo-stores" className="flex flex-col gap-4">
          <h2 id="demo-stores" className="text-lg font-semibold">
            Demo stores
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {stores.map((store) => (
              <li key={store.id}>
                <a
                  href={getStoreUrl(store.slug, host, getRootDomain())}
                  className="flex h-full flex-col gap-1 rounded-lg border p-4 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="font-medium">{store.name}</span>
                  {store.description && (
                    <span dir="auto" className="text-sm text-muted-foreground">
                      {store.description}
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
