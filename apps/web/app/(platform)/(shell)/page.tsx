import { Show } from "@clerk/nextjs";
import { getStoreBySlug } from "@skateshop/db/storefront";
import { Button } from "@skateshop/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";

import { PlyEdge } from "@/components/ply-edge";
import { getDb } from "@/lib/db";
import { demoStoreSlug } from "@/lib/site";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

const facts = [
  {
    title: "Its own address",
    body: "Every store lives on a subdomain you pick when you open it, with its own pages and checkout.",
  },
  {
    title: "Its own languages",
    body: "Sell in English, Spanish, German or Arabic. Each language gets its own product names, links and right-to-left layout where it needs one.",
  },
  {
    title: "Its own Stripe account",
    body: "Payments go straight to the store's Stripe account. Buyers check out as guests, without making an account.",
  },
];

export default async function Page() {
  const host = (await headers()).get("host") ?? "";
  const demoStore = await getStoreBySlug(getDb(), demoStoreSlug);

  return (
    <main>
      <section className="mx-auto flex max-w-6xl flex-col gap-8 px-4 pt-16 pb-14 sm:px-6 sm:pt-24 sm:pb-20">
        <h1 className="max-w-4xl text-[2.5rem] leading-[0.98] font-extrabold tracking-[-0.035em] text-balance font-stretch-expanded sm:text-6xl lg:text-7xl">
          Open a store on its own subdomain, in its own languages
        </h1>
        <p className="max-w-xl text-lg text-pretty text-muted-foreground">
          Skateshop is open source multi-store commerce. Each store sells
          through its own Stripe account and takes guest checkout. It is being
          rebuilt from scratch.
        </p>
        <div className="flex flex-wrap gap-3">
          <Show when="signed-out">
            <Button size="lg" render={<Link href="/sign-up" />}>
              Open a store
            </Button>
          </Show>
          <Show when="signed-in">
            <Button size="lg" render={<Link href="/dashboard" />}>
              Go to your stores
            </Button>
          </Show>
          {demoStore && (
            <Button
              size="lg"
              variant="outline"
              render={
                <a href={getStoreUrl(demoStore.slug, host, getRootDomain())} />
              }
            >
              See a demo store
            </Button>
          )}
          <Button
            size="lg"
            variant="ghost"
            render={<a href="https://github.com/sadmann7/skateshop" />}
          >
            View on GitHub
          </Button>
        </div>
      </section>
      <PlyEdge className="h-9 sm:h-12" />
      <section aria-labelledby="how-it-works" className="bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14 sm:px-6 sm:py-20">
          <h2
            id="how-it-works"
            className="text-2xl font-bold tracking-tight font-stretch-semi-expanded"
          >
            What every store gets
          </h2>
          <ul className="grid gap-8 sm:grid-cols-3">
            {facts.map((fact) => (
              <li key={fact.title} className="flex flex-col gap-2">
                <h3 className="font-semibold">{fact.title}</h3>
                <p className="text-sm text-pretty text-muted-foreground">
                  {fact.body}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
