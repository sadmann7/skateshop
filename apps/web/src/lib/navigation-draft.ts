import type { OwnerNavigation, SocialPlatform } from "@skateshop/db/navigation";

import { formatSocialUrlInput } from "./store-links.ts";

export interface EditorLink {
  key: string;
  label: string;
  labels: Record<string, string>;
  targetKind: OwnerNavigation["headerLinks"][number]["targetKind"];
  pageId: string | null;
  productId: string | null;
  collectionId: string | null;
  url: string;
  isVisible: boolean;
}

export interface EditorFooterColumn {
  key: string;
  heading: string;
  headingLabels: Record<string, string>;
  links: EditorLink[];
}

interface EditorSocial {
  platform: SocialPlatform;
  url: string;
}

export interface NavigationDraft {
  headerLinks: EditorLink[];
  footerColumns: EditorFooterColumn[];
  socialLinks: EditorSocial[];
}

let keyCounter = 0;
function nextKey(prefix: string) {
  keyCounter += 1;
  return `${prefix}-${keyCounter}`;
}

function toEditorLink(
  link: OwnerNavigation["headerLinks"][number],
): EditorLink {
  return {
    key: link.id,
    label: link.label,
    labels: { ...link.labels },
    targetKind: link.targetKind,
    pageId: link.pageId,
    productId: link.productId,
    collectionId: link.collectionId,
    url: link.displayUrl || link.url || "",
    isVisible: link.isVisible,
  };
}

export function toInitialDraft(initial: OwnerNavigation): NavigationDraft {
  return {
    headerLinks: initial.headerLinks.map(toEditorLink),
    footerColumns: initial.footerColumns.map((column) => ({
      key: nextKey("col"),
      heading: column.heading,
      headingLabels: { ...column.headingLabels },
      links: column.links.map(toEditorLink),
    })),
    socialLinks: initial.socialLinks.map((item) => ({
      platform: item.platform,
      url: formatSocialUrlInput(item.url),
    })),
  };
}

export function createEmptyLink(prefix: string): EditorLink {
  return {
    key: nextKey(prefix),
    label: "",
    labels: {},
    targetKind: "path",
    pageId: null,
    productId: null,
    collectionId: null,
    url: "/",
    isVisible: true,
  };
}

export function createFooterColumn(): EditorFooterColumn {
  return {
    key: nextKey("col"),
    heading: "",
    headingLabels: {},
    links: [],
  };
}
