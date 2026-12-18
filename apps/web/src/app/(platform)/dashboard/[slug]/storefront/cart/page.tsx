import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { requireStoreAccess } from "@/lib/store-access";

import { Skeleton } from "../../skeleton";
import { CartBehaviorForm } from "./cart-behavior-form";

export const metadata: Metadata = { title: "Cart" };

type CartPageParams = PageProps<"/dashboard/[slug]/storefront/cart">["params"];

export default function StorefrontCartPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/cart">) {
  return (
    <Main className="flex min-w-0 flex-1">
      <Suspense
        fallback={
          <div aria-busy="true" className="flex min-w-0 flex-1 flex-col">
            <div
              aria-hidden="true"
              className="flex max-w-190 flex-col gap-3 px-4 pt-3 pb-5 lg:px-5 lg:py-4"
            >
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="flex flex-col gap-0.5 border-b border-border px-5 py-4">
                  <div className="flex h-4.5 items-center">
                    <Skeleton className="h-3.5 w-28" />
                  </div>
                  <div className="flex h-4.5 items-center">
                    <Skeleton className="h-3.5 w-56" />
                  </div>
                </div>
                <div className="flex flex-col gap-2 px-5 py-4">
                  <Skeleton className="h-22.5 w-full rounded-lg sm:h-18.5" />
                  <Skeleton className="h-22.5 w-full rounded-lg sm:h-14.5" />
                </div>
                <div className="border-t border-border px-5 py-3">
                  <div className="flex h-4.5 items-center">
                    <Skeleton className="h-3.5 w-40" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        }
      >
        <CartLoader params={params} />
      </Suspense>
    </Main>
  );
}

async function CartLoader({ params }: { params: CartPageParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "storefront");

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
