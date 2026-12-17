import type { Metadata } from "next";

import {
  getOwnerCollection,
  listCollectionProductOptions,
} from "@skateshop/db/collections";
import { Main } from "@skateshop/ui/components/main";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { isProductId } from "@/lib/product-id";
import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { CollectionEditorSkeleton } from "../../products/product-editor-skeleton";
import { deleteCollectionAction } from "../actions";
import { CollectionForm } from "../collection-form";
import { CollectionProducts } from "../collection-products";

export const metadata: Metadata = { title: "Edit collection" };

type CollectionPageProps =
  PageProps<"/dashboard/[slug]/collections/[collectionId]">;

export default function EditCollectionPage(props: CollectionPageProps) {
  return (
    <Main>
      <Suspense fallback={<CollectionEditorSkeleton />}>
        <CollectionEditor {...props} />
      </Suspense>
    </Main>
  );
}

async function CollectionEditor({ params, searchParams }: CollectionPageProps) {
  const [{ slug, collectionId }, { language }] = await Promise.all([
    params,
    searchParams,
  ]);
  const store = await requireStoreAccess(slug, "collections");
  if (!isProductId(collectionId)) notFound();

  const db = await getDb();
  const [collection, options, host] = await Promise.all([
    getOwnerCollection(db, store.id, collectionId, store.defaultLocale),
    listCollectionProductOptions(db, store.id, store.defaultLocale),
    headers().then((list) => list.get("host") ?? ""),
  ]);
  if (!collection) notFound();

  return (
    <CollectionForm
      storeSlug={store.slug}
      collectionId={collection.id}
      languages={getStoreLanguages(store)}
      initialLanguage={typeof language === "string" ? language : undefined}
      storeUrlPreview={getStoreUrlPreview(
        getStoreUrl(store, host, getRootDomain()),
        host,
      )}
      deleteAction={deleteCollectionAction.bind(
        null,
        store.slug,
        collection.id,
      )}
      products={
        <CollectionProducts
          storeSlug={store.slug}
          collectionId={collection.id}
          products={collection.products}
          options={options}
        />
      }
      initialValues={{
        name: collection.name,
        slug: collection.slug,
        description: collection.description ?? "",
        translations: Object.fromEntries(
          collection.translations.map((item) => [
            item.locale,
            {
              name: item.name,
              slug: item.slug,
              description: item.description ?? "",
            },
          ]),
        ),
      }}
    />
  );
}
