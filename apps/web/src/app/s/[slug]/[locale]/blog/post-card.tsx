import { Skeleton } from "@skateshop/ui/components/skeleton";
import { NewspaperIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import type { Translator } from "@/lib/i18n";

import { getTextLanguage } from "@/lib/locales";
import {
  postPath,
  type Storefront,
  type StorefrontPost,
} from "@/lib/storefront";

import { PostMeta } from "./post-meta";

interface PostCardProps {
  storefront: Storefront;
  post: StorefrontPost;
  t: Translator;
  headingLevel?: 2 | 3;
}

export const blogGridClassName =
  "grid gap-x-6 gap-y-10 md:grid-cols-2 md:gap-y-12 lg:grid-cols-3";

const postCardArticleClassName =
  "group relative flex h-full flex-col gap-3.5 md:gap-4";
const postCardCoverClassName =
  "relative flex aspect-3/2 items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile)";
const postCardBodyClassName = "flex flex-col gap-1.5";

export function PostCard({
  storefront,
  post,
  t,
  headingLevel = 2,
}: PostCardProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const textLanguage = getTextLanguage(post.locale, storefront.locale);

  return (
    <li>
      <article className={postCardArticleClassName}>
        <div className={postCardCoverClassName}>
          {post.coverImageUrl ? (
            <Image
              src={post.coverImageUrl}
              alt=""
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
            />
          ) : (
            <NewspaperIcon
              aria-hidden="true"
              className="size-8 text-(--s-soft)/35"
            />
          )}
        </div>
        <div className={postCardBodyClassName}>
          <PostMeta
            publishedAt={post.publishedAt}
            authorName={post.authorName}
            locale={storefront.locale}
            t={t}
          />
          <Heading
            {...textLanguage}
            className="s-heading text-lg/6 text-balance text-(--s-foreground) md:text-xl/7"
          >
            <Link
              href={storefront.href(postPath(post.slug))}
              className="rounded-(--s-radius-badge) group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
            >
              {post.title}
            </Link>
          </Heading>
          {post.excerpt ? (
            <p
              {...textLanguage}
              className="line-clamp-3 text-sm/6 text-(--s-body)"
            >
              {post.excerpt}
            </p>
          ) : null}
        </div>
      </article>
    </li>
  );
}

export function PostCardSkeleton() {
  return (
    <li aria-hidden="true">
      <div className={postCardArticleClassName}>
        <Skeleton className="aspect-3/2 w-full rounded-(--s-radius-tile)" />
        <div className={postCardBodyClassName}>
          <Skeleton className="h-5 w-44 rounded-(--s-radius-badge)" />
          <Skeleton className="h-6 w-4/5 rounded-(--s-radius-badge) md:h-7" />
          <div className="flex flex-col gap-2 py-1">
            <Skeleton className="h-4 w-full rounded-(--s-radius-badge)" />
            <Skeleton className="h-4 w-5/6 rounded-(--s-radius-badge)" />
          </div>
        </div>
      </div>
    </li>
  );
}
