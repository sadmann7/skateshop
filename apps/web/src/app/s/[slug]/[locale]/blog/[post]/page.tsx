import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import { ogSize } from "@/lib/og";
import { richTextToPlainText, sanitizeRichText } from "@/lib/rich-text";
import {
  blogPath,
  getBlogFeedTypes,
  getBlogHref,
  getStorePostBySlug,
  mapLocalePaths,
  postPath,
} from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";
import { getUploadImageOrigin } from "@/lib/upload-origin";

import { PostMeta } from "../post-meta";

type StorePostPageProps = PageProps<"/s/[slug]/[locale]/blog/[post]">;

const maxDescriptionLength = 160;

async function loadPost(params: StorePostPageProps["params"]) {
  const { post } = await params;
  const postSlug = decodeSegment(post);
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  const storePost = await getStorePostBySlug(
    storefront.store,
    storefront.locale,
    postSlug,
  );
  if (!storePost) notFound();

  const localePaths = Object.fromEntries(
    storefront.locales.flatMap((alternateLocale) => {
      const alternateSlug = storePost.slugs[alternateLocale];
      return alternateSlug ? [[alternateLocale, postPath(alternateSlug)]] : [];
    }),
  );

  return {
    storefront,
    post: storePost,
    localePaths,
    requestedSlug: postSlug,
  };
}

function truncate(value: string, length: number) {
  if (value.length <= length) return value;
  return `${value.slice(0, length - 1).trimEnd()}…`;
}

export async function generateMetadata({
  params,
}: StorePostPageProps): Promise<Metadata> {
  const { storefront, post, localePaths } = await loadPost(params);
  const description =
    post.excerpt ||
    truncate(richTextToPlainText(post.body), maxDescriptionLength) ||
    undefined;
  const ogUrl = storefront.href(
    `/meta/post/${encodeURIComponent(post.slug)}/og`,
  );

  return {
    title: post.title,
    description,
    alternates: {
      ...getAlternates(
        mapLocalePaths(localePaths, storefront.canonicalHref),
        storefront.locale,
        storefront.store.defaultLocale,
      ),
      types: getBlogFeedTypes(storefront, getTranslator(storefront.locale)),
    },
    openGraph: {
      siteName: storefront.store.name,
      title: post.title,
      description,
      type: "article",
      publishedTime: post.publishedAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      authors: post.authorName ? [post.authorName] : undefined,
      tags: post.tags,
      images: { url: ogUrl, ...ogSize, alt: post.title },
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description,
      images: [ogUrl],
    },
  };
}

export const instant = false;

const placeholderPostSlug = "_placeholder";

export function generateStaticParams() {
  return [{ post: placeholderPostSlug }];
}

export default async function StorePostPage({ params }: StorePostPageProps) {
  const { storefront, post, localePaths, requestedSlug } =
    await loadPost(params);
  const canonical = storefront.href(postPath(post.slug));
  if (storefront.isDefaultLocalePrefixed) redirect(canonical);
  if (requestedSlug !== post.slug) permanentRedirect(canonical);

  const t = getTranslator(storefront.locale);
  const alternates = mapLocalePaths(localePaths, storefront.href);
  const textLanguage = getTextLanguage(post.locale, storefront.locale);
  const sanitizedBody = sanitizeRichText(post.body, {
    resolveHref: (path) => storefront.href(path),
    imageOrigin: getUploadImageOrigin(),
  });

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <Main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 flex-col bg-(--s-background)"
      >
        <article className="mx-auto flex w-full max-w-170 flex-col gap-4 px-4 pt-8 pb-14 md:gap-5 md:px-0 md:pt-18 md:pb-24">
          <nav
            aria-label={t("store.breadcrumb")}
            className="s-ui flex flex-wrap items-center gap-1.5 text-[13px]/5 text-(--s-soft)"
          >
            <Link
              href={storefront.href()}
              className="rounded-(--s-radius-badge) transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
            >
              {storefront.store.name}
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href={storefront.href(blogPath)}
              className="rounded-(--s-radius-badge) transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
            >
              {t("store.blog")}
            </Link>
          </nav>

          <h1
            {...textLanguage}
            className="s-heading text-[32px]/10 tracking-[-0.03em] text-balance text-(--s-foreground) md:text-[44px]/13"
          >
            {post.title}
          </h1>

          <PostMeta
            publishedAt={post.publishedAt}
            authorName={post.authorName}
            locale={storefront.locale}
            t={t}
            className="md:text-sm/5"
          />

          {post.coverImageUrl ? (
            <div className="relative mt-2 aspect-3/2 overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) md:mt-4">
              <Image
                src={post.coverImageUrl}
                alt={post.coverImageAlt}
                fill
                priority
                sizes="(min-width: 768px) 680px, 100vw"
                className="object-cover"
              />
            </div>
          ) : null}

          {sanitizedBody ? (
            <div
              {...getTextLanguage(post.bodyLocale, storefront.locale)}
              className="s-prose mt-2 md:mt-4"
              dangerouslySetInnerHTML={{ __html: sanitizedBody }}
            />
          ) : null}

          {post.tags.length > 0 ? (
            <ul
              aria-label={t("store.blogTags")}
              className="mt-4 flex flex-wrap gap-1.5 border-t border-(--s-line) pt-6 md:mt-6 md:gap-2"
            >
              {post.tags.map((tag) => (
                <li key={tag}>
                  <Link
                    href={getBlogHref(storefront, { tag })}
                    className="inline-flex min-h-8 max-w-full items-center rounded-(--s-radius-button) px-3 py-1 text-[13px]/5 wrap-anywhere text-(--s-body) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-colors hover:bg-(--s-subtle) hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
                  >
                    {tag}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </article>
      </Main>
    </>
  );
}
