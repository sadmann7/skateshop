import type { Metadata } from "next";

import { getOwnerPost, listOwnerPosts } from "@skateshop/db/posts";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { Skeleton } from "../../skeleton";
import { deletePostAction } from "./actions";
import { BlogLayout, getBlogContext } from "./blog-layout";
import { PostEditor } from "./post-editor";
import { toPostFormValues } from "./post-values";

export const metadata: Metadata = { title: "Blog" };

type BlogPageProps = PageProps<"/dashboard/[slug]/storefront/blog">;

export default function StorefrontBlogPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[slug]/storefront/blog">) {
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
        <BlogIndexLoader params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function BlogIndexLoader({
  params,
  searchParams,
}: Pick<BlogPageProps, "params" | "searchParams">) {
  const [{ slug }, { post: requestedPostId }] = await Promise.all([
    params,
    searchParams,
  ]);
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const [posts, context] = await Promise.all([
    listOwnerPosts(db, store.id, store.defaultLocale),
    getBlogContext(store),
  ]);
  const openPostId =
    posts.find((post) => post.id === requestedPostId)?.id ?? posts[0]?.id;
  const firstPost = openPostId
    ? await getOwnerPost(db, store.id, openPostId, store.defaultLocale)
    : undefined;

  return (
    <BlogLayout
      slug={slug}
      storeUrl={context.storeUrl}
      posts={posts}
      selectedPostId={firstPost?.id ?? null}
      now={new Date()}
      isEditing={false}
    >
      {firstPost ? (
        <div className="hidden min-w-0 flex-1 lg:flex">
          <PostEditor
            key={firstPost.id}
            storeSlug={slug}
            imageOrigin={getUploadImageOrigin()}
            postId={firstPost.id}
            {...context}
            initialValues={toPostFormValues(firstPost)}
            deleteAction={deletePostAction.bind(null, slug, firstPost.id)}
          />
        </div>
      ) : (
        <div className="hidden flex-1 flex-col items-start justify-center gap-3 bg-card p-10 lg:flex">
          <h1 className="text-base/6 font-medium">Write your first post</h1>
          <p className="max-w-md text-sm/5 text-muted-foreground">
            Share news, new drops and guides with your shoppers. Posts live
            under /blog/, and you can schedule one to go live later.
          </p>
          <Button
            render={<Link href={`/dashboard/${slug}/storefront/blog/new`} />}
            className="h-8 rounded-md px-3 text-[13px]"
          >
            New post
          </Button>
        </div>
      )}
    </BlogLayout>
  );
}
