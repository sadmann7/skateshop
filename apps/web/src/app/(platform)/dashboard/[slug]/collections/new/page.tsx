import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getStoreLanguages } from "@/lib/locales";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { CollectionEditorSkeleton } from "../../products/product-editor-skeleton";
import { CollectionForm } from "../collection-form";

export const metadata: Metadata = { title: "New collection" };

export default function NewCollectionPage({
  params,
}: PageProps<"/dashboard/[slug]/collections/new">) {
  return (
    <Main>
      <Suspense fallback={<CollectionEditorSkeleton />}>
        <NewCollectionForm params={params} />
      </Suspense>
    </Main>
  );
}

async function NewCollectionForm({
  params,
}: Pick<PageProps<"/dashboard/[slug]/collections/new">, "params">) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "collections");
  const host = (await headers()).get("host") ?? "";

  return (
    <CollectionForm
      storeSlug={store.slug}
      collectionId={null}
      languages={getStoreLanguages(store)}
      storeUrlPreview={getStoreUrlPreview(
        getStoreUrl(store, host, getRootDomain()),
        host,
      )}
      initialValues={{ name: "", slug: "", description: "", translations: {} }}
    />
  );
}
