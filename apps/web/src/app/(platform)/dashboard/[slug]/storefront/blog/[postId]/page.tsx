import type { Metadata } from "next";

import { getOwnerPost, listOwnerPosts } from "@skateshop/db/posts";
import { Main } from "@skateshop/ui/components/main";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { isProductId } from "@/lib/product-id";
import { requireStoreAccess } from "@/lib/store-access";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { SplitEditorSkeleton } from "../../split-editor-skeleton";
import { deletePostAction } from "../actions";
import { BlogLayout, getBlogContext } from "../blog-layout";
import { PostEditor } from "../post-editor";
import { toPostFormValues } from "../post-values";

export const metadata: Metadata = { title: "Edit post" };

type EditPostParams =
  PageProps<"/dashboard/[slug]/storefront/blog/[postId]">["params"];

export default function StorefrontEditPost({
  params,
}: PageProps<"/dashboard/[slug]/storefront/blog/[postId]">) {
  return (
    <Main className="flex min-w-0 flex-1">
      <Suspense fallback={<SplitEditorSkeleton isEditing variant="blog" />}>
        <EditPostLoader params={params} />
      </Suspense>
    </Main>
  );
}

async function EditPostLoader({ params }: { params: EditPostParams }) {
  const { slug, postId } = await params;
  if (!isProductId(postId)) notFound();

  const store = await requireStoreAccess(slug, "storefront");
  const db = await getDb();
  const [posts, post, context] = await Promise.all([
    listOwnerPosts(db, store.id, store.defaultLocale),
    getOwnerPost(db, store.id, postId, store.defaultLocale),
    getBlogContext(store),
  ]);
  if (!post) notFound();

  return (
    <BlogLayout
      slug={slug}
      posts={posts}
      selectedPostId={post.id}
      now={new Date()}
      isEditing
    >
      <PostEditor
        key={post.id}
        storeSlug={slug}
        imageOrigin={getUploadImageOrigin()}
        postId={post.id}
        {...context}
        initialValues={toPostFormValues(post)}
        deleteAction={deletePostAction.bind(null, slug, post.id)}
      />
    </BlogLayout>
  );
}
