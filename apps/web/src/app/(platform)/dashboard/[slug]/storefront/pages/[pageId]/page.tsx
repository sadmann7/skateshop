import type { Metadata } from "next";

import { getOwnerPage, listOwnerPages } from "@skateshop/db/navigation";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { isProductId } from "@/lib/product-id";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { Skeleton } from "../../../skeleton";
import {
  StorefrontSubnavDesktop,
  StorefrontSubnavMobile,
} from "../../storefront-subnav";
import { deletePageAction } from "../actions";
import { PageEditor } from "../page-editor";
import { PagesListPane } from "../pages-list-pane";

export const metadata: Metadata = { title: "Edit page" };

type EditPageParams =
  PageProps<"/dashboard/[slug]/storefront/pages/[pageId]">["params"];

export default function StorefrontEditPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/pages/[pageId]">) {
  return (
    <main className="-mx-4 -my-5 flex min-h-[calc(100svh-3.5rem)] sm:-mx-6 md:-mx-10 md:-my-7 md:min-h-svh">
      <Suspense
        fallback={
          <div className="flex flex-1 gap-4 p-6">
            <Skeleton className="hidden h-96 w-75 rounded-lg lg:block" />
            <Skeleton className="h-96 flex-1 rounded-lg" />
          </div>
        }
      >
        <EditPageLoader params={params} />
      </Suspense>
    </main>
  );
}

async function EditPageLoader({ params }: { params: EditPageParams }) {
  const { slug, pageId } = await params;
  if (!isProductId(pageId)) notFound();

  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const [pages, page, requestHeaders] = await Promise.all([
    listOwnerPages(db, store.id, store.defaultLocale),
    getOwnerPage(db, store.id, pageId, store.defaultLocale),
    headers(),
  ]);
  if (!page) notFound();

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
        <StorefrontSubnavMobile
          slug={slug}
          className="hidden md:flex xl:hidden"
        />
        <div className="flex min-w-0 flex-1 flex-col lg:flex-row">
          <PagesListPane
            storeSlug={slug}
            pages={pages}
            selectedPageId={page.id}
            hideOnMobile
          />
          <PageEditor
            key={page.id}
            storeSlug={slug}
            imageOrigin={getUploadImageOrigin()}
            pageId={page.id}
            storeUrl={storeUrl}
            storeUrlPreview={storeUrlPreview}
            languages={languages}
            initialValues={{
              title: page.title,
              slug: page.slug,
              body: page.body,
              kind: page.kind,
              isVisible: page.isVisible,
              linkInFooterHelp: page.isLinkedInFooterHelp,
              translations: Object.fromEntries(
                page.translations.map((item) => [
                  item.locale,
                  { title: item.title, slug: item.slug, body: item.body },
                ]),
              ),
            }}
            deleteAction={deletePageAction.bind(null, slug, page.id)}
          />
        </div>
      </div>
    </>
  );
}
