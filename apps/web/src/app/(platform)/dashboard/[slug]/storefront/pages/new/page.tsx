import type { Metadata } from "next";

import { listOwnerPages } from "@skateshop/db/navigation";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { Skeleton } from "../../../skeleton";
import {
  StorefrontSubnavDesktop,
  StorefrontSubnavMobile,
} from "../../storefront-subnav";
import { PageEditor } from "../page-editor";
import { PagesListPane } from "../pages-list-pane";

export const metadata: Metadata = { title: "New page" };

type NewPageParams =
  PageProps<"/dashboard/[slug]/storefront/pages/new">["params"];

export default function StorefrontNewPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/pages/new">) {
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
        <NewPageLoader params={params} />
      </Suspense>
    </main>
  );
}

async function NewPageLoader({ params }: { params: NewPageParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const [pages, requestHeaders] = await Promise.all([
    listOwnerPages(db, store.id, store.defaultLocale),
    headers(),
  ]);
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
            selectedPageId={null}
            hideOnMobile
          />
          <PageEditor
            storeSlug={slug}
            imageOrigin={getUploadImageOrigin()}
            pageId={null}
            storeUrl={storeUrl}
            storeUrlPreview={storeUrlPreview}
            languages={languages}
            initialValues={{
              title: "",
              slug: "",
              body: "",
              kind: null,
              isVisible: true,
              linkInFooterHelp: false,
              translations: {},
            }}
          />
        </div>
      </div>
    </>
  );
}
