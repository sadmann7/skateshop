import type { Metadata } from "next";

import { Suspense } from "react";

import { requireOwnerStore } from "@/lib/owner-store";

import { Skeleton } from "../../skeleton";
import { CartBehaviorForm } from "./cart-behavior-form";

export const metadata: Metadata = { title: "Cart" };

type CartPageParams = PageProps<"/dashboard/[slug]/storefront/cart">["params"];

export default function StorefrontCartPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/cart">) {
  return (
    <main className="flex min-w-0 flex-1">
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

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="sr-only">Cart</h1>
        <div className="flex max-w-190 flex-col gap-3 px-4 pt-3 pb-5 lg:px-5 lg:py-4">
          <CartBehaviorForm slug={slug} initialValue={store.cartBehavior} />
        </div>
      </div>
    </>
  );
}
