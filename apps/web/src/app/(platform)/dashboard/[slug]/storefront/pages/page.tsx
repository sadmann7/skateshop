import type { Metadata } from "next";

import { getOwnerPage, listOwnerPages } from "@skateshop/db/navigation";
import { Button } from "@skateshop/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { Skeleton } from "../../skeleton";
import {
  StorefrontSubnavDesktop,
  StorefrontSubnavMobile,
} from "../storefront-subnav";
import { deletePageAction } from "./actions";
import { PageEditor } from "./page-editor";
import { PagesListPane } from "./pages-list-pane";

export const metadata: Metadata = { title: "Pages" };

type PagesParams = PageProps<"/dashboard/[slug]/storefront/pages">["params"];

export default function StorefrontPagesPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/pages">) {
  return (
    <main className="-mx-4 -my-5 flex min-h-[calc(100svh-3.5rem)] sm:-mx-6 md:-mx-10 md:-my-7 md:min-h-svh">
      <Suspense
        fallback={
          <div className="flex flex-1 gap-4 p-6">
            <Skeleton className="h-96 w-75 rounded-lg" />
            <Skeleton className="hidden h-96 flex-1 rounded-lg lg:block" />
          </div>
        }
      >
        <PagesIndexLoader params={params} />
      </Suspense>
    </main>
  );
}

async function PagesIndexLoader({ params }: { params: PagesParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const [pages, requestHeaders] = await Promise.all([
    listOwnerPages(db, store.id, store.defaultLocale),
    headers(),
  ]);
  const firstPageSummary = pages[0] ?? null;
  const firstPage = firstPageSummary
    ? await getOwnerPage(db, store.id, firstPageSummary.id, store.defaultLocale)
    : undefined;
  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");
  const storeUrlPreview = getStoreUrlPreview(storeUrl, host);
  const languages = getStoreLanguages(store);

  return (
    <>
      <StorefrontSubnavDesktop
        slug={slug}
        storeUrl={storeUrl}
        storeHost={storeHost}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <StorefrontSubnavMobile slug={slug} />
        <div className="flex min-w-0 flex-1 flex-col lg:flex-row">
          <PagesListPane
            storeSlug={slug}
            pages={pages}
            selectedPageId={firstPage?.id ?? null}
          />

          {firstPage ? (
            <div className="hidden min-w-0 flex-1 lg:flex">
              <PageEditor
                key={firstPage.id}
                storeSlug={slug}
                imageOrigin={getUploadImageOrigin()}
                pageId={firstPage.id}
                storeUrl={storeUrl}
                storeUrlPreview={storeUrlPreview}
                languages={languages}
                initialValues={{
                  title: firstPage.title,
                  slug: firstPage.slug,
                  body: firstPage.body,
                  kind: firstPage.kind,
                  isVisible: firstPage.isVisible,
                  linkInFooterHelp: firstPage.isLinkedInFooterHelp,
                  translations: Object.fromEntries(
                    firstPage.translations.map((item) => [
                      item.locale,
                      { title: item.title, slug: item.slug, body: item.body },
                    ]),
                  ),
                }}
                deleteAction={deletePageAction.bind(null, slug, firstPage.id)}
              />
            </div>
          ) : (
            <div className="hidden flex-1 flex-col items-start justify-center gap-3 bg-card p-10 lg:flex">
              <h1 className="text-base/6 font-medium">Write your first page</h1>
              <p className="max-w-md text-sm/5 text-muted-foreground">
                Add pages like About, Shipping or Returns. Pages always live
                under /pages/ and can be linked from your header menu or footer.
              </p>
              <Button
                render={
                  <Link href={`/dashboard/${slug}/storefront/pages/new`} />
                }
                className="h-8 rounded-md px-3 text-[13px]"
              >
                New page
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
