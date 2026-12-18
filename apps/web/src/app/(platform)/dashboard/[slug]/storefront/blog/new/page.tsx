import type { Metadata } from "next";

import { listOwnerPosts } from "@skateshop/db/posts";
import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { SplitEditorSkeleton } from "../../split-editor-skeleton";
import { BlogLayout, getBlogContext } from "../blog-layout";
import { PostEditor } from "../post-editor";
import { emptyPostValues } from "../post-values";

export const metadata: Metadata = { title: "New post" };

type NewPostParams =
  PageProps<"/dashboard/[slug]/storefront/blog/new">["params"];

export default function StorefrontNewPost({
  params,
}: PageProps<"/dashboard/[slug]/storefront/blog/new">) {
  return (
    <Main className="flex min-w-0 flex-1">
      <Suspense fallback={<SplitEditorSkeleton isEditing variant="blog" />}>
        <NewPostLoader params={params} />
      </Suspense>
    </Main>
  );
}

async function NewPostLoader({ params }: { params: NewPostParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "storefront");
  const db = await getDb();
  const [posts, context] = await Promise.all([
    listOwnerPosts(db, store.id, store.defaultLocale),
    getBlogContext(store),
  ]);

  return (
    <BlogLayout
      slug={slug}
      posts={posts}
      selectedPostId={null}
      now={new Date()}
      isEditing
    >
      <PostEditor
        storeSlug={slug}
        imageOrigin={getUploadImageOrigin()}
        postId={null}
        {...context}
        initialValues={emptyPostValues}
      />
    </BlogLayout>
  );
}
