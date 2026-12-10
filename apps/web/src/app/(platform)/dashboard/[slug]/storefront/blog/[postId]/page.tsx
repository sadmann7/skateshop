import type { Metadata } from "next";

import { getOwnerPost, listOwnerPosts } from "@skateshop/db/posts";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { isProductId } from "@/lib/product-id";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { Skeleton } from "../../../skeleton";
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
    <main className="-mx-4 -my-5 flex min-h-[calc(100svh-3.5rem)] sm:-mx-6 md:-mx-10 md:-my-7 md:min-h-svh">
      <Suspense
        fallback={
          <div className="flex flex-1 gap-4 p-6">
            <Skeleton className="hidden h-96 w-75 rounded-lg lg:block" />
            <Skeleton className="h-96 flex-1 rounded-lg" />
          </div>
        }
      >
        <EditPostLoader params={params} />
      </Suspense>
    </main>
  );
}

async function EditPostLoader({ params }: { params: EditPostParams }) {
  const { slug, postId } = await params;
  if (!isProductId(postId)) notFound();

  const store = await requireOwnerStore(slug);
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
      storeUrl={context.storeUrl}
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
