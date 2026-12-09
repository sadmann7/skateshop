import type { Metadata } from "next";

import { headers } from "next/headers";
import { Suspense } from "react";

import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../../skeleton";
import {
  StorefrontSubnavDesktop,
  StorefrontSubnavMobile,
} from "../storefront-subnav";
import { CartBehaviorForm } from "./cart-behavior-form";

export const metadata: Metadata = { title: "Cart" };

type CartPageParams = PageProps<"/dashboard/[slug]/storefront/cart">["params"];

export default function StorefrontCartPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/cart">) {
  return (
    <main className="-mx-4 -my-5 flex min-h-[calc(100svh-3.5rem)] sm:-mx-6 md:-mx-10 md:-my-7 md:min-h-svh">
      <Suspense
        fallback={
          <div className="flex max-w-190 flex-1 flex-col gap-3 p-6">
            <Skeleton className="h-44 w-full rounded-lg" />
          </div>
        }
      >
        <CartLoader params={params} />
      </Suspense>
    </main>
  );
}

async function CartLoader({ params }: { params: CartPageParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");

  return (
    <>
      <StorefrontSubnavDesktop
        slug={slug}
        storeUrl={storeUrl}
        storeHost={storeHost}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <StorefrontSubnavMobile slug={slug} />
        <div className="hidden h-14 shrink-0 items-center border-b border-border bg-card px-5 lg:flex">
          <h2 className="text-base/6 font-medium tracking-[-0.012em]">Cart</h2>
        </div>
        <div className="flex max-w-190 flex-col gap-3 px-4 pt-3 pb-5 lg:px-5 lg:py-4">
          <CartBehaviorForm slug={slug} initialValue={store.cartBehavior} />
        </div>
      </div>
    </>
  );
}
