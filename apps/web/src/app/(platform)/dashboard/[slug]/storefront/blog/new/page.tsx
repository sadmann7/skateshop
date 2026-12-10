import type { Metadata } from "next";

import { listOwnerPosts } from "@skateshop/db/posts";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { Skeleton } from "../../../skeleton";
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
    <main className="-mx-4 -my-5 flex min-h-[calc(100svh-3.5rem)] sm:-mx-6 md:-mx-10 md:-my-7 md:min-h-svh">
      <Suspense
        fallback={
          <div className="flex flex-1 gap-4 p-6">
            <Skeleton className="hidden h-96 w-75 rounded-lg lg:block" />
            <Skeleton className="h-96 flex-1 rounded-lg" />
          </div>
        }
      >
        <NewPostLoader params={params} />
      </Suspense>
    </main>
  );
}

async function NewPostLoader({ params }: { params: NewPostParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const [posts, context] = await Promise.all([
    listOwnerPosts(db, store.id, store.defaultLocale),
    getBlogContext(store),
  ]);

  return (
    <BlogLayout
      slug={slug}
      storeUrl={context.storeUrl}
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
