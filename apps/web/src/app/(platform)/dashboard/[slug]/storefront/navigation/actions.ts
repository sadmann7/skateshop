"use server";

import {
  type NavigationLinkInput,
  saveStoreNavigation,
  type SocialPlatform,
  socialPlatforms,
} from "@skateshop/db/navigation";
import { revalidatePath, updateTag } from "next/cache";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";
import { normalizeSocialUrl, sanitizeStoreUrl } from "@/lib/store-links";

export interface NavigationLinkPayload {
  label: string;
  labels?: Record<string, string> | null;
  targetKind: "page" | "product" | "collection" | "path" | "url";
  pageId: string | null;
  productId: string | null;
  collectionId: string | null;
  url: string | null;
  isVisible: boolean;
}

export interface NavigationSavePayload {
  headerLinks: NavigationLinkPayload[];
  footerColumns: {
    heading: string;
    headingLabels?: Record<string, string> | null;
    links: NavigationLinkPayload[];
  }[];
  socialLinks: {
    platform: SocialPlatform;
    url: string;
  }[];
}

export interface NavigationSaveResult {
  error?: string;
  fieldErrors?: Record<string, string>;
  savedAt?: number;
}

function validateNavLink(
  link: NavigationLinkPayload,
  key: string,
  fieldErrors: Record<string, string>,
): NavigationLinkInput | null {
  const label = link.label.trim();
  const isEntityTarget =
    (link.targetKind === "page" && Boolean(link.pageId)) ||
    (link.targetKind === "collection" && Boolean(link.collectionId)) ||
    (link.targetKind === "product" && Boolean(link.productId));
  if (!isEntityTarget && !label) {
    fieldErrors[`${key}.label`] = "Add a label for this link.";
    return null;
  }
  if (label.length > 80) {
    fieldErrors[`${key}.label`] = "Keep the label to 80 characters.";
    return null;
  }

  if (link.targetKind === "page" && link.pageId) {
    return {
      label,
      labels: link.labels ?? null,
      targetKind: "page",
      pageId: link.pageId,
      isVisible: link.isVisible,
    };
  }
  if (link.targetKind === "collection" && link.collectionId) {
    return {
      label,
      labels: link.labels ?? null,
      targetKind: "collection",
      collectionId: link.collectionId,
      isVisible: link.isVisible,
    };
  }
  if (link.targetKind === "product" && link.productId) {
    return {
      label,
      labels: link.labels ?? null,
      targetKind: "product",
      productId: link.productId,
      isVisible: link.isVisible,
    };
  }

  const validated = sanitizeStoreUrl(link.url ?? "");
  if (!validated) {
    fieldErrors[`${key}.url`] =
      "Enter a store path starting with / or an https:// link.";
    return null;
  }

  return {
    label,
    labels: link.labels ?? null,
    targetKind: validated.kind,
    url: validated.href,
    isVisible: link.isVisible,
  };
}

export async function publishNavigationAction(
  slug: string,
  payload: NavigationSavePayload,
): Promise<NavigationSaveResult> {
  const store = await requireStoreAccess(slug, "storefront");
  const fieldErrors: Record<string, string> = {};

  const headerLinks: NavigationLinkInput[] = [];
  for (const [index, link] of payload.headerLinks.entries()) {
    const valid = validateNavLink(link, `header.${index}`, fieldErrors);
    if (valid) headerLinks.push(valid);
  }

  const footerColumns: {
    heading: string;
    headingLabels?: Record<string, string> | null;
    links: NavigationLinkInput[];
  }[] = [];
  for (const [columnIndex, column] of payload.footerColumns.entries()) {
    const links: NavigationLinkInput[] = [];
    for (const [linkIndex, link] of column.links.entries()) {
      const valid = validateNavLink(
        link,
        `footer.${columnIndex}.${linkIndex}`,
        fieldErrors,
      );
      if (valid) links.push(valid);
    }
    if (links.length > 0) {
      footerColumns.push({
        heading: column.heading.trim() || "Links",
        headingLabels: column.headingLabels ?? null,
        links,
      });
    }
  }

  const socialLinks: { platform: SocialPlatform; url: string }[] = [];
  for (const item of payload.socialLinks) {
    if (!socialPlatforms.includes(item.platform)) continue;
    const normalized = normalizeSocialUrl(item.url);
    if (normalized === null) {
      fieldErrors[`social.${item.platform}`] =
        "Enter a valid https:// profile link.";
      continue;
    }
    if (normalized) {
      socialLinks.push({ platform: item.platform, url: normalized });
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      error: "Check the highlighted links before publishing.",
      fieldErrors,
    };
  }

  const result = await saveStoreNavigation(await getDb(), store.id, {
    headerLinks,
    footerColumns,
    socialLinks,
  });

  if (result.error) {
    const messages: Record<typeof result.error, string> = {
      "too-many-header-links": "Keep the header menu to six links.",
      "too-many-footer-columns": "Keep the footer to four columns.",
      "too-many-footer-links": "Keep each footer column to twelve links.",
      "invalid-target":
        "One of the linked pages, collections or products was removed. Reload and try again.",
      "invalid-url": "Use a store path starting with / or an https:// link.",
      "invalid-label": "Every link needs a label up to 80 characters.",
    };
    return { error: messages[result.error] };
  }

  revalidatePath(`/dashboard/${slug}/storefront`, "layout");
  updateTag(cacheTags.store(store.id));
  return { savedAt: Date.now() };
}
