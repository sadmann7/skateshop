import type { Metadata } from "next";

import { getOwnerPage, listOwnerPages } from "@skateshop/db/navigation";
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
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { SplitEditorSkeleton } from "../../split-editor-skeleton";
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
    <Main className="flex min-w-0 flex-1">
      <Suspense fallback={<SplitEditorSkeleton isEditing />}>
        <EditPageLoader params={params} />
      </Suspense>
    </Main>
  );
}

async function EditPageLoader({ params }: { params: EditPageParams }) {
  const { slug, pageId } = await params;
  if (!isProductId(pageId)) notFound();

  const store = await requireStoreAccess(slug, "storefront");
  const db = await getDb();
  const [pages, page, requestHeaders] = await Promise.all([
    listOwnerPages(db, store.id, store.defaultLocale),
    getOwnerPage(db, store.id, pageId, store.defaultLocale),
    headers(),
  ]);
  if (!page) notFound();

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
