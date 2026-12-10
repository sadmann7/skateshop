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
      <article className="group relative flex h-full flex-col gap-3.5 md:gap-4">
        <div className="relative flex aspect-3/2 items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile)">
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
        <div className="flex flex-col gap-1.5">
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
