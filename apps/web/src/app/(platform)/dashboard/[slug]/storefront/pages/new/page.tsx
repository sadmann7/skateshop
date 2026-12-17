import type { Metadata } from "next";

import { listOwnerPages } from "@skateshop/db/navigation";
import { Main } from "@skateshop/ui/components/main";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { SplitEditorSkeleton } from "../../split-editor-skeleton";
import { PageEditor } from "../page-editor";
import { PagesListPane } from "../pages-list-pane";

export const metadata: Metadata = { title: "New page" };

type NewPageParams =
  PageProps<"/dashboard/[slug]/storefront/pages/new">["params"];

export default function StorefrontNewPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/pages/new">) {
  return (
    <Main className="flex min-w-0 flex-1">
      <Suspense fallback={<SplitEditorSkeleton isEditing />}>
        <NewPageLoader params={params} />
      </Suspense>
    </Main>
  );
}

async function NewPageLoader({ params }: { params: NewPageParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "storefront");
  const db = await getDb();
  const [pages, requestHeaders] = await Promise.all([
    listOwnerPages(db, store.id, store.defaultLocale),
    headers(),
  ]);
  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  const storeUrlPreview = getStoreUrlPreview(storeUrl, host);
  const languages = getStoreLanguages(store);

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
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
