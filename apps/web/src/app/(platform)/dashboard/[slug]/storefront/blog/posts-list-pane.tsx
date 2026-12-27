import type { OwnerPostListItem } from "@skateshop/db/posts";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import { getPostState, postStateLabels } from "@/lib/post-form";

import { PostDate } from "./post-date";

const postStateDots = {
  published: "bg-success",
  scheduled: "bg-warning",
  draft: "bg-muted-foreground",
};

interface PostsListPaneProps {
  storeSlug: string;
  posts: OwnerPostListItem[];
  selectedPostId: string | null;
  now: Date;
  hideOnMobile?: boolean;
}

function PostMeta({ post, now }: { post: OwnerPostListItem; now: Date }) {
  const state = getPostState(post, now);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs/4 text-muted-foreground">
      <span className="inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full px-2 text-[11px]/4 font-medium text-soft-foreground ring-1 ring-border ring-inset">
        <span
          aria-hidden="true"
          className={cn("size-1.5 shrink-0 rounded-full", postStateDots[state])}
        />
        {postStateLabels[state]}
      </span>
      {post.publishedAt && state !== "draft" ? (
        <span className="truncate">
          <PostDate date={post.publishedAt} />
        </span>
      ) : null}
    </span>
  );
}

export function PostsListPane({
  storeSlug,
  posts,
  selectedPostId,
  now,
  hideOnMobile = false,
}: PostsListPaneProps) {
  const basePath = `/dashboard/${storeSlug}/storefront/blog`;

  return (
    <>
      <aside
        aria-label="Posts"
        className="hidden w-75 shrink-0 flex-col border-e border-border bg-card lg:flex"
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
          <h2 className="text-base/6 font-medium tracking-[-0.012em]">Blog</h2>
          <Button
            variant="outline"
            render={<Link href={`${basePath}/new`} />}
            className="h-8 rounded-md px-3 text-[13px]"
          >
            New post
          </Button>
        </div>

        <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
          {posts.length === 0 ? (
            <p className="px-3 py-4 text-[13px]/5 text-muted-foreground">
              No posts yet. Share news, drops and guides.
            </p>
          ) : (
            posts.map((post) => (
              <Link
                key={post.id}
                href={`${basePath}/${post.id}`}
                aria-current={post.id === selectedPostId ? "page" : undefined}
                className={cn(
                  "flex flex-col gap-1 rounded-md px-3 py-2 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  post.id === selectedPostId
                    ? "bg-secondary text-foreground"
                    : "hover:bg-secondary/60",
                )}
              >
                <span className="truncate text-[13px]/5 font-medium text-foreground">
                  {post.title || "Untitled post"}
                </span>
                <PostMeta post={post} now={now} />
              </Link>
            ))
          )}
        </div>
      </aside>

      {!hideOnMobile ? (
        <div className="flex flex-col gap-3 px-4 pt-3 pb-6 lg:hidden">
          <div className="flex flex-col overflow-hidden rounded-lg bg-card shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
            <div className="flex items-center justify-between gap-2 p-3">
              <h1 className="text-sm/5 font-medium">Blog</h1>
              <Button
                variant="outline"
                render={<Link href={`${basePath}/new`} />}
                className="h-7 rounded-md px-3 text-[13px]"
              >
                New post
              </Button>
            </div>
            {posts.length === 0 ? (
              <p className="border-t border-border px-3 py-4 text-[13px]/5 text-muted-foreground">
                No posts yet. Share news, drops and guides.
              </p>
            ) : (
              posts.map((post) => (
                <Link
                  key={post.id}
                  href={`${basePath}/${post.id}`}
                  className="flex min-h-14 items-center gap-2 border-t border-border px-3 py-2 transition-colors hover:bg-secondary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:-outline-offset-2 focus-visible:outline-none focus-visible:ring-inset"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-sm/5 font-medium text-foreground">
                      {post.title || "Untitled post"}
                    </span>
                    <PostMeta post={post} now={now} />
                  </span>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                  />
                </Link>
              ))
            )}
          </div>
          <p className="text-xs/4 text-muted-foreground">
            Posts live under /blog/. Schedule one to publish it later.
          </p>
        </div>
      ) : null}
    </>
  );
}
