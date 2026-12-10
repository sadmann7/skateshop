import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowLeftIcon, ArrowRightIcon, NewspaperIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import type { Translator } from "@/lib/i18n";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import {
  blogPath,
  getBlogHref,
  getStorePosts,
  mapLocalePaths,
  normalizeBlogPage,
  normalizeBlogTag,
  postPath,
  postsPerPage,
  type Storefront,
  type StorefrontPost,
} from "@/lib/storefront";

import { PostMeta } from "./post-meta";

type BlogPageProps = PageProps<"/s/[slug]/[locale]/blog">;

const maxTagLinks = 20;

async function readBlogQuery(searchParams: BlogPageProps["searchParams"]) {
  const params = await searchParams;
  return {
    tag: normalizeBlogTag(params.tag),
    page: normalizeBlogPage(params.page),
  };
}

export async function generateMetadata({
  searchParams,
}: BlogPageProps): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  const t = getTranslator(storefront.locale);
  const { tag, page } = await readBlogQuery(searchParams);
  const title = tag ? t("store.blogTagTitle", { tag }) : t("store.blog");
  const localePaths = Object.fromEntries(
    storefront.locales.map((code) => [code, blogPath]),
  );

  return {
    title,
    alternates: tag
      ? {
          canonical: getBlogHref(
            { href: storefront.canonicalHref },
            { tag, page },
          ),
        }
      : page > 1
        ? {
            canonical: getBlogHref(
              { href: storefront.canonicalHref },
              { page },
            ),
          }
        : getAlternates(
            mapLocalePaths(localePaths, storefront.canonicalHref),
            storefront.locale,
            storefront.store.defaultLocale,
          ),
    robots: tag ? { index: false, follow: true } : undefined,
    openGraph: { siteName: storefront.store.name, title, type: "website" },
  };
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  const t = getTranslator(storefront.locale);
  const alternates = mapLocalePaths(
    Object.fromEntries(storefront.locales.map((code) => [code, blogPath])),
    storefront.href,
  );

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 flex-col bg-(--s-background)"
      >
        <div className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-6 px-4 pt-6 pb-12 md:gap-10 md:px-6 md:pt-10 md:pb-24 lg:px-12">
          <Suspense>
            <BlogPosts
              storefront={storefront}
              searchParams={searchParams}
              t={t}
            />
          </Suspense>
        </div>
      </main>
    </>
  );
}

interface BlogPostsProps {
  storefront: Storefront;
  searchParams: BlogPageProps["searchParams"];
  t: Translator;
}

function getTagLinks(posts: StorefrontPost[], currentTag: string) {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const tags = [...counts]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .map(([tag]) => tag)
    .slice(0, maxTagLinks);
  if (currentTag && !tags.includes(currentTag)) tags.push(currentTag);
  return tags;
}

async function BlogPosts({ storefront, searchParams, t }: BlogPostsProps) {
  const { tag, page } = await readBlogQuery(searchParams);
  if (storefront.isDefaultLocalePrefixed) {
    permanentRedirect(getBlogHref(storefront, { tag, page }));
  }

  const allPosts = await getStorePosts(storefront.store, storefront.locale);
  const posts = tag
    ? allPosts.filter((post) => post.tags.includes(tag))
    : allPosts;
  const pageCount = Math.max(1, Math.ceil(posts.length / postsPerPage));
  if (page > pageCount) notFound();
  const pagePosts = posts.slice((page - 1) * postsPerPage, page * postsPerPage);
  const tags = getTagLinks(allPosts, tag);

  return (
    <>
      <div className="flex flex-col gap-4 md:gap-5">
        <h1 className="s-heading text-[22px]/7 wrap-anywhere text-(--s-foreground) md:text-[32px]/10 rtl:md:text-[30px]/11">
          {tag ? t("store.blogTagTitle", { tag }) : t("store.blog")}
        </h1>
        {tags.length > 0 ? (
          <nav aria-label={t("store.blogTags")}>
            <ul className="flex flex-wrap gap-1.5 md:gap-2">
              {["", ...tags].map((item) => {
                const isCurrent = item === tag;
                return (
                  <li key={item || "all"}>
                    <Link
                      href={getBlogHref(storefront, { tag: item })}
                      aria-current={isCurrent ? "page" : undefined}
                      className={cn(
                        "inline-flex min-h-8 max-w-full items-center rounded-(--s-radius-button) px-3 py-1 text-[13px]/5 wrap-anywhere transition-colors focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none md:min-h-9 md:px-3.5 md:text-sm/5",
                        isCurrent
                          ? "bg-(--s-foreground) font-medium text-(--s-background)"
                          : "text-(--s-body) shadow-[inset_0_0_0_1px_var(--s-control-line)] hover:bg-(--s-subtle) hover:text-(--s-foreground)",
                      )}
                    >
                      {item || t("store.blogAllPosts")}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
      </div>

      {pagePosts.length === 0 ? (
        <section
          aria-labelledby="blog-status"
          className="flex flex-col gap-3 rounded-(--s-radius-tile) border border-dashed border-(--s-line) p-6 md:p-8"
        >
          <h2
            id="blog-status"
            className="text-base/6 font-medium wrap-anywhere text-(--s-foreground)"
          >
            {tag ? t("store.blogTagEmpty", { tag }) : t("store.blogEmpty")}
          </h2>
          {tag ? (
            <Link
              href={getBlogHref(storefront, {})}
              className="s-ui self-start text-sm/5 text-(--s-foreground) underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
            >
              {t("store.blogAllPosts")}
            </Link>
          ) : null}
        </section>
      ) : (
        <ul className="grid gap-x-6 gap-y-10 md:grid-cols-2 md:gap-y-12 lg:grid-cols-3">
          {pagePosts.map((post) => (
            <PostCard key={post.id} storefront={storefront} post={post} t={t} />
          ))}
        </ul>
      )}

      {pageCount > 1 ? (
        <nav
          aria-label={t("store.blogPagination")}
          className="s-ui flex items-center justify-between gap-4 border-t border-(--s-line) pt-6 text-sm/5"
        >
          <PageLink
            href={
              page > 1 ? getBlogHref(storefront, { tag, page: page - 1 }) : null
            }
            rel="prev"
          >
            <ArrowLeftIcon
              aria-hidden="true"
              className="size-4 rtl:rotate-180"
            />
            {t("store.blogNewer")}
          </PageLink>
          <p className="text-(--s-soft)">
            {t("store.blogPageOf", { page, count: pageCount })}
          </p>
          <PageLink
            href={
              page < pageCount
                ? getBlogHref(storefront, { tag, page: page + 1 })
                : null
            }
            rel="next"
          >
            {t("store.blogOlder")}
            <ArrowRightIcon
              aria-hidden="true"
              className="size-4 rtl:rotate-180"
            />
          </PageLink>
        </nav>
      ) : null}
    </>
  );
}

interface PageLinkProps {
  href: string | null;
  rel: "prev" | "next";
  children: React.ReactNode;
}

function PageLink({ href, rel, children }: PageLinkProps) {
  if (!href) return <span className="min-w-0 flex-1" />;
  return (
    <span
      className={cn("flex min-w-0 flex-1", rel === "next" && "justify-end")}
    >
      <Link
        href={href}
        rel={rel}
        className="inline-flex items-center gap-1.5 rounded-(--s-radius-badge) font-medium text-(--s-foreground) hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
      >
        {children}
      </Link>
    </span>
  );
}

interface PostCardProps {
  storefront: Storefront;
  post: StorefrontPost;
  t: Translator;
}

function PostCard({ storefront, post, t }: PostCardProps) {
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
          <h2
            {...textLanguage}
            className="s-heading text-lg/6 text-balance text-(--s-foreground) md:text-xl/7"
          >
            <Link
              href={storefront.href(postPath(post.slug))}
              className="rounded-(--s-radius-badge) group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
            >
              {post.title}
            </Link>
          </h2>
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
