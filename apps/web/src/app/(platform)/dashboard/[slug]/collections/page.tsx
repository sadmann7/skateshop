import type { Metadata } from "next";

import { listOwnerCollections } from "@skateshop/db/collections";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { requireStoreAccess } from "@/lib/store-access";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { CollectionsList } from "./collections-list";

export const metadata: Metadata = { title: "Collections" };

type CollectionsPageProps = PageProps<"/dashboard/[slug]/collections">;

const getCollections = cache(async (slug: string) => {
  const store = await requireStoreAccess(slug, "collections");
  const collections = await listOwnerCollections(
    await getDb(),
    store.id,
    store.defaultLocale,
  );
  return { store, collections };
});

async function loadCollections({ params }: CollectionsPageProps) {
  const { slug } = await params;
  return getCollections(slug);
}

export default function CollectionsPage(props: CollectionsPageProps) {
  return (
    <Main className="flex flex-col gap-6 md:gap-8">
      <PageHeader
        title="Collections"
        description={
          <Suspense
            fallback={
              <span className="flex h-4.5 items-center">
                <Skeleton className="h-3.5 w-24" />
              </span>
            }
          >
            <CollectionsSummary {...props} />
          </Suspense>
        }
        actions={
          <Suspense fallback={<Skeleton className="h-8 w-28 rounded-md" />}>
            <NewCollectionAction {...props} />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <div aria-busy="true" className="flex flex-col gap-3">
            <div className="flex flex-col divide-y rounded-xl border bg-card">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="flex items-center gap-3 py-3 ps-2 pe-4"
                >
                  <Skeleton className="size-7 shrink-0 rounded-sm" />
                  <Skeleton className="h-4 w-5 shrink-0" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-4 w-32" />
                    </div>
                    <div className="flex h-4 items-center">
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col sm:block">
              <div className="flex h-5 items-center">
                <Skeleton className="h-3.5 w-full max-w-96" />
              </div>
              <div className="flex h-5 items-center sm:hidden">
                <Skeleton className="h-3.5 w-40" />
              </div>
            </div>
          </div>
        }
      >
        <Collections {...props} />
      </Suspense>
    </Main>
  );
}

async function CollectionsSummary(props: CollectionsPageProps) {
  const { collections } = await loadCollections(props);
  if (collections.length === 0) {
    return "Group products so shoppers can browse them together.";
  }
  return collections.length === 1
    ? "1 collection"
    : `${collections.length} collections`;
}

async function NewCollectionAction(props: CollectionsPageProps) {
  const { store, collections } = await loadCollections(props);
  if (collections.length === 0) return null;

  return (
    <Button
      size="sm"
      render={<Link href={`/dashboard/${store.slug}/collections/new`} />}
    >
      New collection
    </Button>
  );
}

async function Collections(props: CollectionsPageProps) {
  const { store, collections } = await loadCollections(props);

  if (collections.length === 0) {
    return (
      <div className="flex flex-col items-center gap-5 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center sm:px-8 sm:py-18">
        <div aria-hidden="true" className="flex items-center gap-2">
          <span className="flex h-17.5 w-14 flex-col items-center justify-center gap-1.5 rounded-[10px] bg-muted">
            <span className="h-1.5 w-8 rounded-full bg-foreground" />
            <span className="h-1.5 w-8 rounded-full bg-foreground/40" />
            <span className="h-1.5 w-8 rounded-full bg-foreground/40" />
          </span>
          <span className="flex h-17.5 w-14 items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-border text-muted-foreground">
            <PlusIcon className="size-5" />
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg leading-6 font-semibold text-foreground">
            Make your first collection
          </h2>
          <p className="max-w-95 text-sm leading-5 text-muted-foreground">
            Group products like decks or wheels. Shoppers can browse each
            collection on its own page.
          </p>
        </div>
        <Button
          render={<Link href={`/dashboard/${store.slug}/collections/new`} />}
        >
          New collection
        </Button>
      </div>
    );
  }

  return (
    <CollectionsList
      storeSlug={store.slug}
      languages={getStoreLanguages(store)}
      collections={collections}
    />
  );
}
