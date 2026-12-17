import { headers } from "next/headers";
import { Suspense } from "react";

import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../skeleton";
import { BackLink, EditorFrame, ViewStoreLink } from "./editor-frame";

type StorefrontParams = LayoutProps<"/dashboard/[slug]/storefront">["params"];

export default function StorefrontLayout({
  children,
  params,
}: LayoutProps<"/dashboard/[slug]/storefront">) {
  return (
    <EditorFrame
      back={
        <Suspense
          fallback={<Skeleton className="h-8 w-8 rounded-md sm:w-32" />}
        >
          <StoreBackLink params={params} />
        </Suspense>
      }
      viewStore={
        <Suspense fallback={<Skeleton className="h-8 w-24 rounded-md" />}>
          <StoreViewLink params={params} />
        </Suspense>
      }
    >
      {children}
    </EditorFrame>
  );
}

async function StoreBackLink({ params }: { params: StorefrontParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "storefront");
  return <BackLink slug={slug} storeName={store.name} />;
}

async function StoreViewLink({ params }: { params: StorefrontParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "storefront");
  const host = (await headers()).get("host") ?? "";
  return <ViewStoreLink storeUrl={getStoreUrl(store, host, getRootDomain())} />;
}
