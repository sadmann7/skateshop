import type { OwnerPost } from "@skateshop/db/posts";

export interface PostFormText {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverImageAlt: string;
}

export interface PostFormValues extends PostFormText {
  status: "draft" | "published";
  publishedAt: string | null;
  coverImageUrl: string | null;
  coverImageKey: string | null;
  authorName: string;
  tags: string;
  translations: Partial<Record<string, PostFormText>>;
}

export const emptyPostValues: PostFormValues = {
  title: "",
  slug: "",
  excerpt: "",
  body: "",
  coverImageAlt: "",
  status: "draft",
  publishedAt: null,
  coverImageUrl: null,
  coverImageKey: null,
  authorName: "",
  tags: "",
  translations: {},
};

export function toPostFormValues(post: OwnerPost): PostFormValues {
  return {
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    body: post.body,
    coverImageAlt: post.coverImageAlt,
    status: post.status,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    coverImageUrl: post.coverImageUrl,
    coverImageKey: post.coverImageKey,
    authorName: post.authorName ?? "",
    tags: post.tags.join(", "),
    translations: Object.fromEntries(
      post.translations.map((item) => [
        item.locale,
        {
          title: item.title,
          slug: item.slug,
          excerpt: item.excerpt,
          body: item.body,
          coverImageAlt: item.coverImageAlt,
        },
      ]),
    ),
  };
}
