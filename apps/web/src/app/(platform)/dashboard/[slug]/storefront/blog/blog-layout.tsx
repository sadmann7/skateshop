import type { OwnerStore } from "@skateshop/db/dashboard";
import type { OwnerPostListItem } from "@skateshop/db/posts";

import { headers } from "next/headers";

import { getStoreLanguages, type StoreLanguage } from "@/lib/locales";
import { getStoreUrlPreview } from "@/lib/product-handle";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import {
  StorefrontSubnavDesktop,
  StorefrontSubnavMobile,
} from "../storefront-subnav";
import { PostsListPane } from "./posts-list-pane";

export interface BlogContext {
  storeUrl: string;
  storeUrlPreview: string;
  languages: StoreLanguage[];
}

export async function getBlogContext(store: OwnerStore): Promise<BlogContext> {
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  return {
    storeUrl,
    storeUrlPreview: getStoreUrlPreview(storeUrl, host),
    languages: getStoreLanguages(store),
  };
}

interface BlogLayoutProps {
  slug: string;
  storeUrl: string;
  posts: OwnerPostListItem[];
  selectedPostId: string | null;
  now: Date;
  isEditing: boolean;
  children: React.ReactNode;
}

export function BlogLayout({
  slug,
  storeUrl,
  posts,
  selectedPostId,
  now,
  isEditing,
  children,
}: BlogLayoutProps) {
  return (
    <>
      <StorefrontSubnavDesktop
        slug={slug}
        storeUrl={storeUrl}
        storeHost={storeUrl.replace(/^https?:\/\//, "")}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <StorefrontSubnavMobile
          slug={slug}
          className={isEditing ? "hidden md:flex xl:hidden" : undefined}
        />
        <div className="flex min-w-0 flex-1 flex-col lg:flex-row">
          <PostsListPane
            storeSlug={slug}
            posts={posts}
            selectedPostId={selectedPostId}
            now={now}
            hideOnMobile={isEditing}
          />
          {children}
        </div>
      </div>
    </>
  );
}
