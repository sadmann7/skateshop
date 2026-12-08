"use client";

import type { OwnerNavigation, SocialPlatform } from "@skateshop/db/navigation";

import {
  maxFooterColumns,
  maxFooterLinksPerColumn,
  maxHeaderLinks,
  socialPlatformMeta,
} from "@skateshop/db/navigation";
import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@skateshop/ui/components/dialog";
import { Input } from "@skateshop/ui/components/input";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import {
  Sortable,
  SortableHandle,
  SortableItem,
} from "@skateshop/ui/components/sortable";
import { Tabs, TabsList, TabsTab } from "@skateshop/ui/components/tabs";
import { useShortcut } from "@skateshop/ui/hooks/use-shortcut";
import { cn } from "@skateshop/ui/lib/utils";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  GripVerticalIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import type { StoreLanguage } from "@/lib/locales";

import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { formatSocialUrlInput } from "@/lib/store-links";

import {
  type NavigationLinkPayload,
  type NavigationSavePayload,
  publishNavigationAction,
} from "./actions";

interface EditorLink {
  key: string;
  label: string;
  labels: Record<string, string>;
  targetKind: NavigationLinkPayload["targetKind"];
  pageId: string | null;
  productId: string | null;
  collectionId: string | null;
  url: string;
  isVisible: boolean;
}

interface EditorFooterColumn {
  key: string;
  heading: string;
  headingLabels: Record<string, string>;
  links: EditorLink[];
}

interface EditorSocial {
  platform: SocialPlatform;
  url: string;
}

interface NavigationDraft {
  headerLinks: EditorLink[];
  footerColumns: EditorFooterColumn[];
  socialLinks: EditorSocial[];
}

interface NavigationEditorProps {
  slug: string;
  storeUrl: string;
  languages: StoreLanguage[];
  initial: OwnerNavigation;
}

let keyCounter = 0;
function nextKey(prefix: string) {
  keyCounter += 1;
  return `${prefix}-${keyCounter}`;
}

function toInitialDraft(initial: OwnerNavigation): NavigationDraft {
  return {
    headerLinks: initial.headerLinks.map((link) => ({
      key: link.id,
      label: link.label,
      labels: { ...(link.labels ?? {}) },
      targetKind: link.targetKind,
      pageId: link.pageId,
      productId: link.productId,
      collectionId: link.collectionId,
      url: link.displayUrl || link.url || "",
      isVisible: link.isVisible,
    })),
    footerColumns: initial.footerColumns.map((column, index) => ({
      key: `col-${index}`,
      heading: column.heading,
      headingLabels: { ...(column.headingLabels ?? {}) },
      links: column.links.map((link) => ({
        key: link.id,
        label: link.label,
        labels: { ...(link.labels ?? {}) },
        targetKind: link.targetKind,
        pageId: link.pageId,
        productId: link.productId,
        collectionId: link.collectionId,
        url: link.displayUrl || link.url || "",
        isVisible: link.isVisible,
      })),
    })),
    socialLinks: initial.socialLinks.map((item) => ({
      platform: item.platform,
      url: formatSocialUrlInput(item.url),
    })),
  };
}

function cleanLocaleRecord(record: Record<string, string>) {
  const cleaned: Record<string, string> = {};
  for (const [locale, value] of Object.entries(record)) {
    const trimmed = value.trim();
    if (trimmed) cleaned[locale] = trimmed;
  }
  return Object.keys(cleaned).length > 0 ? cleaned : null;
}

function mapLinkToPayload(link: EditorLink): NavigationLinkPayload {
  return {
    label: link.label,
    labels: cleanLocaleRecord(link.labels),
    targetKind: link.targetKind,
    pageId: link.pageId,
    productId: link.productId,
    collectionId: link.collectionId,
    url:
      link.targetKind === "path" || link.targetKind === "url" ? link.url : null,
    isVisible: link.isVisible,
  };
}

function toPayload(draft: NavigationDraft): NavigationSavePayload {
  return {
    headerLinks: draft.headerLinks.map(mapLinkToPayload),
    footerColumns: draft.footerColumns.map((column) => ({
      heading: column.heading,
      headingLabels: cleanLocaleRecord(column.headingLabels),
      links: column.links.map(mapLinkToPayload),
    })),
    socialLinks: draft.socialLinks,
  };
}

function getTargetLocaleLabel(
  link: EditorLink,
  targets: OwnerNavigation["targets"],
  locale: string,
) {
  if (link.targetKind === "page" && link.pageId) {
    return (
      targets.pages.find((item) => item.id === link.pageId)?.labelsByLocale[
        locale
      ] ?? ""
    );
  }
  if (link.targetKind === "collection" && link.collectionId) {
    return (
      targets.collections.find((item) => item.id === link.collectionId)
        ?.labelsByLocale[locale] ?? ""
    );
  }
  if (link.targetKind === "product" && link.productId) {
    return (
      targets.products.find((item) => item.id === link.productId)
        ?.labelsByLocale[locale] ?? ""
    );
  }
  return "";
}

function getLinkInputValue(
  link: EditorLink,
  locale: string,
  defaultLocale: string,
) {
  return locale === defaultLocale ? link.label : (link.labels[locale] ?? "");
}

function getLinkPlaceholder(
  link: EditorLink,
  targets: OwnerNavigation["targets"],
  locale: string,
  defaultLocale: string,
) {
  if (locale === defaultLocale) return "Label";
  return getTargetLocaleLabel(link, targets, locale) || link.label || "Label";
}

function getDisplayLinkLabel(
  link: EditorLink,
  targets: OwnerNavigation["targets"],
  locale: string,
  defaultLocale: string,
) {
  if (locale === defaultLocale) return link.label || "Untitled link";
  return (
    link.labels[locale]?.trim() ||
    getTargetLocaleLabel(link, targets, locale) ||
    link.label ||
    "Untitled link"
  );
}

function getDisplayColumnHeading(
  column: EditorFooterColumn,
  colIndex: number,
  locale: string,
  defaultLocale: string,
) {
  if (locale === defaultLocale) {
    return column.heading || `Column ${colIndex + 1}`;
  }
  return (
    column.headingLabels[locale]?.trim() ||
    column.heading ||
    `Column ${colIndex + 1}`
  );
}

function getLabelPatch(
  link: EditorLink,
  locale: string,
  defaultLocale: string,
  value: string,
): Partial<EditorLink> {
  if (locale === defaultLocale) return { label: value };
  return { labels: { ...link.labels, [locale]: value } };
}

function moveInList<T>(items: T[], index: number, offset: -1 | 1) {
  const target = index + offset;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  if (!moved) return items;
  copy.splice(target, 0, moved);
  return copy;
}

function draftKey(draft: NavigationDraft) {
  return JSON.stringify(toPayload(draft));
}

function createEmptyLink(prefix: string): EditorLink {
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

function reorderByKeys<T extends { key: string }>(items: T[], order: string[]) {
  const byKey = new Map(items.map((item) => [item.key, item]));
  return order.flatMap((key) => {
    const item = byKey.get(key);
    return item ? [item] : [];
  });
}

export function NavigationEditor({
  slug,
  storeUrl,
  languages,
  initial,
}: NavigationEditorProps) {
  const router = useRouter();
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingFocusKeyRef = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [savedDraft, setSavedDraft] = useState(() => toInitialDraft(initial));
  const [draft, setDraft] = useState(() => toInitialDraft(initial));
  const defaultLocale = languages[0]?.locale ?? "en";
  const [selectedLocale, setSelectedLocale] = useState(defaultLocale);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [editingHeaderKey, setEditingHeaderKey] = useState<string | null>(null);
  const [editingColumnKey, setEditingColumnKey] = useState<string | null>(null);
  const [editingFooterLink, setEditingFooterLink] = useState<{
    columnKey: string;
    linkKey: string;
  } | null>(null);

  const activeLanguage =
    languages.find((item) => item.locale === selectedLocale) ?? languages[0];
  const isDefaultLocale = selectedLocale === defaultLocale;
  const isDirty = draftKey(draft) !== draftKey(savedDraft);
  useLeaveGuard(isDirty);

  useEffect(() => {
    const key = pendingFocusKeyRef.current;
    if (!key) return;
    pendingFocusKeyRef.current = null;
    containerRef.current
      ?.querySelector<HTMLElement>(`[data-nav-focus="${CSS.escape(key)}"]`)
      ?.focus();
  }, [draft.headerLinks.length]);

  useEffect(() => {
    const firstField = Object.keys(fieldErrors)[0];
    if (!firstField) return;
    containerRef.current
      ?.querySelector<HTMLElement>(
        `[data-nav-field="${CSS.escape(firstField)}"]`,
      )
      ?.focus();
  }, [fieldErrors]);

  function updateDraft(updater: (current: NavigationDraft) => NavigationDraft) {
    setDraft(updater);
    setError("");
    setFieldErrors({});
    setStatus("");
  }

  function onDiscard() {
    setDraft(savedDraft);
    setError("");
    setFieldErrors({});
    setStatus("");
  }

  function onPublish() {
    if (isPending) return;
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof publishNavigationAction>>;
      try {
        result = await publishNavigationAction(slug, toPayload(draft));
      } catch {
        setError(
          "Navigation couldn't be published. Reload the page and try again.",
        );
        return;
      }
      if (result.error) {
        setError(result.error);
        const nextFieldErrors = result.fieldErrors ?? {};
        if (
          Object.keys(nextFieldErrors).some((key) => key.endsWith(".label"))
        ) {
          setSelectedLocale(defaultLocale);
        }
        setFieldErrors(nextFieldErrors);
        return;
      }
      setSavedDraft(draft);
      setFieldErrors({});
      setError("");
      setStatus("Published.");
      router.refresh();
    });
  }

  useShortcut("mod+s", onPublish, {
    when: () => isDirty && !isPending,
    description: "Publish navigation",
  });

  function updateHeaderLink(linkKey: string, patch: Partial<EditorLink>) {
    updateDraft((current) => ({
      ...current,
      headerLinks: current.headerLinks.map((item) =>
        item.key === linkKey ? { ...item, ...patch } : item,
      ),
    }));
  }

  function addHeaderLink(openDialogOnMobile = false) {
    if (draft.headerLinks.length >= maxHeaderLinks) return;
    const item = createEmptyLink("hdr");
    if (!openDialogOnMobile) {
      pendingFocusKeyRef.current = `header.${item.key}.label`;
    }
    updateDraft((current) => ({
      ...current,
      headerLinks: [...current.headerLinks, item],
    }));
    if (openDialogOnMobile) setEditingHeaderKey(item.key);
  }

  function removeHeaderLink(linkKey: string) {
    updateDraft((current) => ({
      ...current,
      headerLinks: current.headerLinks.filter((item) => item.key !== linkKey),
    }));
    if (editingHeaderKey === linkKey) setEditingHeaderKey(null);
  }

  function addFooterColumn(openDialog = false) {
    if (draft.footerColumns.length >= maxFooterColumns) return;
    const column: EditorFooterColumn = {
      key: nextKey("col"),
      heading: "",
      headingLabels: {},
      links: [],
    };
    updateDraft((current) => ({
      ...current,
      footerColumns: [...current.footerColumns, column],
    }));
    if (openDialog) setEditingColumnKey(column.key);
  }

  function updateFooterColumnHeading(columnKey: string, heading: string) {
    updateDraft((current) => ({
      ...current,
      footerColumns: current.footerColumns.map((col) => {
        if (col.key !== columnKey) return col;
        if (isDefaultLocale) return { ...col, heading };
        return {
          ...col,
          headingLabels: { ...col.headingLabels, [selectedLocale]: heading },
        };
      }),
    }));
  }

  function removeFooterColumn(columnKey: string) {
    updateDraft((current) => ({
      ...current,
      footerColumns: current.footerColumns.filter(
        (col) => col.key !== columnKey,
      ),
    }));
    if (editingColumnKey === columnKey) setEditingColumnKey(null);
  }

  function addFooterLink(columnKey: string, openEditor = true) {
    const column = draft.footerColumns.find((col) => col.key === columnKey);
    if (!column || column.links.length >= maxFooterLinksPerColumn) return;
    const item = createEmptyLink("ftr");
    updateDraft((current) => ({
      ...current,
      footerColumns: current.footerColumns.map((col) =>
        col.key === columnKey ? { ...col, links: [...col.links, item] } : col,
      ),
    }));
    if (openEditor) {
      setEditingFooterLink({ columnKey, linkKey: item.key });
    }
  }

  function updateFooterLink(
    columnKey: string,
    linkKey: string,
    patch: Partial<EditorLink>,
  ) {
    updateDraft((current) => ({
      ...current,
      footerColumns: current.footerColumns.map((col) =>
        col.key === columnKey
          ? {
              ...col,
              links: col.links.map((item) =>
                item.key === linkKey ? { ...item, ...patch } : item,
              ),
            }
          : col,
      ),
    }));
  }

  function removeFooterLink(columnKey: string, linkKey: string) {
    updateDraft((current) => ({
      ...current,
      footerColumns: current.footerColumns.map((col) =>
        col.key === columnKey
          ? { ...col, links: col.links.filter((item) => item.key !== linkKey) }
          : col,
      ),
    }));
    if (
      editingFooterLink?.columnKey === columnKey &&
      editingFooterLink.linkKey === linkKey
    ) {
      setEditingFooterLink(null);
    }
  }

  function reorderFooterLinks(columnKey: string, order: string[]) {
    updateDraft((current) => ({
      ...current,
      footerColumns: current.footerColumns.map((col) =>
        col.key === columnKey
          ? { ...col, links: reorderByKeys(col.links, order) }
          : col,
      ),
    }));
  }

  const activeHeaderLink = editingHeaderKey
    ? (draft.headerLinks.find((item) => item.key === editingHeaderKey) ?? null)
    : null;
  const activeColumn = editingColumnKey
    ? (draft.footerColumns.find((col) => col.key === editingColumnKey) ?? null)
    : null;
  const activeFooterLinkEntry = editingFooterLink
    ? (draft.footerColumns
        .find((col) => col.key === editingFooterLink.columnKey)
        ?.links.find((item) => item.key === editingFooterLink.linkKey) ?? null)
    : null;

  const actionButtons = (
    <>
      {isDirty ? (
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={onDiscard}
          className="h-8 rounded-md px-3 text-[13px]"
        >
          Discard
        </Button>
      ) : (
        <Button
          variant="outline"
          render={<a href={storeUrl} target="_blank" rel="noreferrer" />}
          className="h-8 rounded-md px-3 text-[13px]"
        >
          Preview store
          <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
        </Button>
      )}
      <Button
        type="button"
        disabled={!isDirty || isPending}
        onClick={onPublish}
        className="h-8 rounded-md px-3 text-[13px]"
      >
        {isPending ? "Publishing…" : "Publish"}
      </Button>
    </>
  );

  return (
    <div
      ref={containerRef}
      className="flex min-w-0 flex-1 flex-col bg-background"
    >
      <div className="hidden h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-6 md:flex">
        <h1 className="text-base/6 font-medium tracking-[-0.012em]">
          Navigation
        </h1>
        <div className="flex items-center gap-2">
          <p
            role="status"
            className="me-1 text-xs/4 text-muted-foreground empty:hidden"
          >
            {isDirty ? "Unsaved changes" : status}
          </p>
          {actionButtons}
        </div>
      </div>

      <div className="flex w-full max-w-190 flex-col gap-3 px-4 pt-3 pb-6 md:px-6 md:py-5">
        {languages.length > 1 ? (
          <div className="flex flex-col gap-1.5">
            <Tabs
              value={selectedLocale}
              onValueChange={setSelectedLocale}
              className="flex flex-col"
            >
              <TabsList
                aria-label="Navigation language"
                className="h-9 w-full justify-start gap-4 rounded-none border-b border-border bg-transparent p-0"
              >
                {languages.map((item) => (
                  <TabsTab
                    key={item.locale}
                    value={item.locale}
                    className="-mb-px h-9 flex-none rounded-none border-b-2 border-transparent bg-transparent px-0 pb-2 text-[13px]/5 font-normal text-soft-foreground shadow-none hover:text-foreground data-selected:border-foreground data-selected:bg-transparent data-selected:font-medium data-selected:text-foreground data-selected:shadow-none dark:data-selected:bg-transparent"
                  >
                    {item.label}
                  </TabsTab>
                ))}
              </TabsList>
            </Tabs>
            {!isDefaultLocale && activeLanguage ? (
              <p className="text-xs/4.5 text-muted-foreground">
                Translating link labels and footer headings into{" "}
                {activeLanguage.label}. Linked pages, collections and products
                translate automatically unless overridden.
              </p>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-[13px]/5 text-destructive"
          >
            {error}
          </p>
        ) : null}

        <section
          aria-labelledby={`${id}-header`}
          className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_rgb(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
        >
          <div className="flex flex-col gap-0.5">
            <h2 id={`${id}-header`} className="text-sm/5 font-medium">
              Header menu
            </h2>
            <p className="hidden text-[13px]/5 text-muted-foreground md:block">
              Shown under the store name. Up to six links.
            </p>
            <p className="text-[13px]/5 text-muted-foreground md:hidden">
              Shown in the menu on phones. Up to six links.
            </p>
          </div>

          <div className="flex flex-col">
            {draft.headerLinks.length === 0 ? (
              <p className="border-t border-border py-3 text-[13px]/5 text-muted-foreground">
                No header links yet. Add links to pages, collections or
                products.
              </p>
            ) : (
              <Sortable
                value={draft.headerLinks.map((item) => item.key)}
                onValueChange={(order) =>
                  updateDraft((current) => ({
                    ...current,
                    headerLinks: reorderByKeys(current.headerLinks, order),
                  }))
                }
                getItemLabel={(key) =>
                  draft.headerLinks.find((item) => item.key === key)?.label ||
                  "Header link"
                }
                className="flex flex-col"
              >
                {draft.headerLinks.map((link, index) => {
                  const labelError = fieldErrors[`header.${index}.label`];
                  const urlError = fieldErrors[`header.${index}.url`];
                  return (
                    <SortableItem
                      key={link.key}
                      value={link.key}
                      className={cn(
                        "flex items-start gap-2 border-t border-border py-2 data-dragging:opacity-80 data-moving:rounded-md data-moving:ring-2 data-moving:ring-ring md:py-1.5",
                        !link.isVisible && "opacity-55",
                      )}
                    >
                      <SortableHandle
                        value={link.key}
                        aria-label={`Reorder ${link.label || `link ${index + 1}`}`}
                        className="mt-0.5 inline-flex size-7 shrink-0 cursor-grab items-center justify-center rounded-sm text-[#a3a3a3] transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing md:mt-0.5 md:size-6 dark:text-[#5c5c5c]"
                      >
                        <GripVerticalIcon
                          aria-hidden="true"
                          className="size-3.5"
                        />
                      </SortableHandle>

                      <div className="hidden min-w-0 flex-1 flex-col gap-1.5 md:flex">
                        <div className="flex items-center gap-2">
                          <div className="relative w-40 shrink-0">
                            <Input
                              data-nav-focus={`header.${link.key}.label`}
                              data-nav-field={`header.${index}.label`}
                              aria-label={
                                isDefaultLocale
                                  ? `Header link ${index + 1} label`
                                  : `Header link ${index + 1} label in ${activeLanguage?.label ?? selectedLocale}`
                              }
                              lang={activeLanguage?.locale}
                              dir={activeLanguage?.direction}
                              placeholder={getLinkPlaceholder(
                                link,
                                initial.targets,
                                selectedLocale,
                                defaultLocale,
                              )}
                              maxLength={80}
                              value={getLinkInputValue(
                                link,
                                selectedLocale,
                                defaultLocale,
                              )}
                              aria-invalid={labelError ? true : undefined}
                              onChange={(event) =>
                                updateHeaderLink(
                                  link.key,
                                  getLabelPatch(
                                    link,
                                    selectedLocale,
                                    defaultLocale,
                                    event.target.value,
                                  ),
                                )
                              }
                              className={cn(
                                "h-8 w-full rounded-md px-2.5 text-[13px]",
                                !link.isVisible && "pe-14",
                              )}
                            />
                            {!link.isVisible ? (
                              <span className="pointer-events-none absolute end-1.5 top-1/2 -translate-y-1/2 rounded-sm bg-secondary px-1.5 text-[10px]/4 font-medium text-muted-foreground">
                                Hidden
                              </span>
                            ) : null}
                          </div>
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <Input
                              data-nav-field={`header.${index}.url`}
                              aria-label={`Header link ${index + 1} URL`}
                              placeholder="/pages/about or https://…"
                              dir="ltr"
                              spellCheck={false}
                              value={link.url}
                              aria-invalid={urlError ? true : undefined}
                              onChange={(event) => {
                                const value = event.target.value;
                                updateHeaderLink(link.key, {
                                  targetKind: value.startsWith("https://")
                                    ? "url"
                                    : "path",
                                  pageId: null,
                                  productId: null,
                                  collectionId: null,
                                  url: value,
                                });
                              }}
                              className="h-8 min-w-0 flex-1 rounded-md px-2.5 font-mono text-[13px]"
                            />
                            <TargetPickerMenu
                              targets={initial.targets}
                              onPick={(picked) =>
                                updateHeaderLink(link.key, {
                                  label: link.label || picked.label,
                                  targetKind: picked.targetKind,
                                  pageId: picked.pageId,
                                  productId: picked.productId,
                                  collectionId: picked.collectionId,
                                  url: picked.url,
                                })
                              }
                            />
                          </div>
                          <button
                            type="button"
                            aria-label={
                              link.isVisible
                                ? `Hide ${link.label || `link ${index + 1}`}`
                                : `Show ${link.label || `link ${index + 1}`}`
                            }
                            onClick={() =>
                              updateHeaderLink(link.key, {
                                isVisible: !link.isVisible,
                              })
                            }
                            className="inline-flex h-7 w-11 shrink-0 items-center justify-center rounded-sm px-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                          >
                            {link.isVisible ? "Hide" : "Show"}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${link.label || `link ${index + 1}`}`}
                            onClick={() => removeHeaderLink(link.key)}
                            className="inline-flex h-7 shrink-0 items-center rounded-sm px-1.5 text-xs text-muted-foreground transition-colors hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                          >
                            Remove
                          </button>
                        </div>
                        {labelError || urlError ? (
                          <p className="text-xs/4 text-destructive">
                            {labelError ?? urlError}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => setEditingHeaderKey(link.key)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md text-start focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:hidden"
                      >
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex items-center gap-1.5 text-[13px]/5 font-medium text-foreground">
                            <span className="truncate">
                              {getDisplayLinkLabel(
                                link,
                                initial.targets,
                                selectedLocale,
                                defaultLocale,
                              )}
                            </span>
                            {!link.isVisible ? (
                              <span className="rounded-sm bg-secondary px-1.5 text-[11px]/4.5 font-medium text-muted-foreground">
                                Hidden
                              </span>
                            ) : null}
                          </span>
                          <span
                            dir="ltr"
                            className="truncate font-mono text-xs/4 text-muted-foreground"
                          >
                            {link.url || "/"}
                          </span>
                        </span>
                        <ChevronRightIcon
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                        />
                      </button>
                    </SortableItem>
                  );
                })}
              </Sortable>
            )}

            {draft.headerLinks.length < maxHeaderLinks ? (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => addHeaderLink(false)}
                  className="hidden items-center gap-1 rounded-sm text-[13px]/5 font-medium text-soft-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:inline-flex"
                >
                  <PlusIcon aria-hidden="true" className="size-3.5" />
                  Add link
                </button>
                <button
                  type="button"
                  onClick={() => addHeaderLink(true)}
                  className="inline-flex items-center gap-1 rounded-sm text-[13px]/5 font-medium text-soft-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:hidden"
                >
                  <PlusIcon aria-hidden="true" className="size-3.5" />
                  Add link
                </button>
              </div>
            ) : null}
          </div>
        </section>

        <section
          aria-labelledby={`${id}-footer`}
          className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_rgb(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
        >
          <div className="flex flex-col gap-0.5">
            <h2 id={`${id}-footer`} className="text-sm/5 font-medium">
              Footer
            </h2>
            <p className="text-[13px]/5 text-muted-foreground">
              Columns of links under the store description.
            </p>
          </div>

          <div className="hidden flex-col gap-3 md:flex">
            {draft.footerColumns.length === 0 ? (
              <p className="text-[13px]/5 text-muted-foreground">
                No footer columns yet. Add a column for links like Shipping,
                Returns or About.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {draft.footerColumns.map((column, colIndex) => (
                  <div
                    key={column.key}
                    className="flex min-w-0 flex-col gap-1.5 rounded-md p-2.5 shadow-[0_0_0_1px_rgb(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
                  >
                    <div className="flex items-center gap-1">
                      <Input
                        aria-label={
                          isDefaultLocale
                            ? `Footer column ${colIndex + 1} heading`
                            : `Footer column ${colIndex + 1} heading in ${activeLanguage?.label ?? selectedLocale}`
                        }
                        lang={activeLanguage?.locale}
                        dir={activeLanguage?.direction}
                        placeholder={
                          isDefaultLocale
                            ? "Heading"
                            : column.heading || "Heading"
                        }
                        maxLength={60}
                        value={
                          isDefaultLocale
                            ? column.heading
                            : (column.headingLabels[selectedLocale] ?? "")
                        }
                        onChange={(event) =>
                          updateFooterColumnHeading(
                            column.key,
                            event.target.value,
                          )
                        }
                        className="h-8 min-w-0 flex-1 rounded-md px-2.5 text-[13px]"
                      />
                      <button
                        type="button"
                        aria-label={`Remove ${column.heading || `column ${colIndex + 1}`}`}
                        onClick={() => removeFooterColumn(column.key)}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <Trash2Icon aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>

                    <Sortable
                      value={column.links.map((item) => item.key)}
                      onValueChange={(order) =>
                        reorderFooterLinks(column.key, order)
                      }
                      getItemLabel={(key) =>
                        column.links.find((item) => item.key === key)?.label ||
                        "Footer link"
                      }
                      className="flex flex-col gap-1"
                    >
                      {column.links.map((link, linkIndex) => {
                        const linkError =
                          fieldErrors[
                            `footer.${colIndex}.${linkIndex}.label`
                          ] ??
                          fieldErrors[`footer.${colIndex}.${linkIndex}.url`];
                        return (
                          <SortableItem
                            key={link.key}
                            value={link.key}
                            className={cn(
                              "flex flex-col gap-0.5 rounded-sm data-dragging:opacity-80 data-moving:ring-2 data-moving:ring-ring",
                              !link.isVisible && "opacity-55",
                            )}
                          >
                            <div className="group flex items-center gap-1">
                              <SortableHandle
                                value={link.key}
                                aria-label={`Reorder ${link.label || "footer link"}`}
                                className="inline-flex size-5 shrink-0 cursor-grab items-center justify-center rounded-sm text-[#a3a3a3] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing dark:text-[#5c5c5c]"
                              >
                                <GripVerticalIcon
                                  aria-hidden="true"
                                  className="size-3"
                                />
                              </SortableHandle>
                              <button
                                type="button"
                                data-nav-field={`footer.${colIndex}.${linkIndex}.label`}
                                onClick={() =>
                                  setEditingFooterLink({
                                    columnKey: column.key,
                                    linkKey: link.key,
                                  })
                                }
                                className="min-w-0 flex-1 truncate rounded-sm text-start text-[13px]/5 text-soft-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                              >
                                {getDisplayLinkLabel(
                                  link,
                                  initial.targets,
                                  selectedLocale,
                                  defaultLocale,
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label={
                                  link.isVisible
                                    ? `Hide ${link.label || "footer link"}`
                                    : `Show ${link.label || "footer link"}`
                                }
                                onClick={() =>
                                  updateFooterLink(column.key, link.key, {
                                    isVisible: !link.isVisible,
                                  })
                                }
                                className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                              >
                                {link.isVisible ? (
                                  <EyeIcon
                                    aria-hidden="true"
                                    className="size-3"
                                  />
                                ) : (
                                  <EyeOffIcon
                                    aria-hidden="true"
                                    className="size-3"
                                  />
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${link.label || "footer link"}`}
                                onClick={() =>
                                  removeFooterLink(column.key, link.key)
                                }
                                className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                              >
                                <XIcon aria-hidden="true" className="size-3" />
                              </button>
                            </div>
                            {linkError ? (
                              <p className="ps-6 text-[11px]/4 text-destructive">
                                {linkError}
                              </p>
                            ) : null}
                          </SortableItem>
                        );
                      })}
                    </Sortable>

                    {column.links.length < maxFooterLinksPerColumn ? (
                      <button
                        type="button"
                        onClick={() => addFooterLink(column.key, true)}
                        className="mt-0.5 inline-flex items-center gap-1 self-start rounded-sm text-xs/4 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <PlusIcon aria-hidden="true" className="size-3" />
                        Add link
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            {draft.footerColumns.length < maxFooterColumns ? (
              <button
                type="button"
                onClick={() => addFooterColumn(false)}
                className="inline-flex items-center gap-1 self-start rounded-sm text-[13px]/5 font-medium text-soft-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <PlusIcon aria-hidden="true" className="size-3.5" />
                Add column
              </button>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 md:hidden">
            {draft.footerColumns.map((column, colIndex) => (
              <button
                key={column.key}
                type="button"
                onClick={() => setEditingColumnKey(column.key)}
                className="flex items-center justify-between gap-2 rounded-md px-3 py-2.5 text-start shadow-[0_0_0_1px_rgb(0_0_0/8%)] transition-colors hover:bg-secondary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[13px]/5 font-medium text-foreground">
                    {getDisplayColumnHeading(
                      column,
                      colIndex,
                      selectedLocale,
                      defaultLocale,
                    )}
                  </span>
                  <span className="truncate text-xs/4 text-muted-foreground">
                    {column.links.length > 0
                      ? column.links
                          .map((item) =>
                            getDisplayLinkLabel(
                              item,
                              initial.targets,
                              selectedLocale,
                              defaultLocale,
                            ),
                          )
                          .join(" · ")
                      : "No links yet"}
                  </span>
                </span>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                />
              </button>
            ))}
            {draft.footerColumns.length < maxFooterColumns ? (
              <button
                type="button"
                onClick={() => addFooterColumn(true)}
                className="inline-flex items-center gap-1 self-start pt-0.5 text-[13px]/5 font-medium text-soft-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <PlusIcon aria-hidden="true" className="size-3.5" />
                Add column
              </button>
            ) : null}
          </div>
        </section>

        <section
          aria-labelledby={`${id}-social`}
          className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_rgb(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
        >
          <div className="flex flex-col gap-0.5">
            <h2 id={`${id}-social`} className="text-sm/5 font-medium">
              Social links
            </h2>
            <p className="text-[13px]/5 text-muted-foreground">
              Shown as icons in the footer. Empty ones are left out.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 md:gap-2">
            {draft.socialLinks.map((social) => {
              const meta = socialPlatformMeta[social.platform];
              const socialError = fieldErrors[`social.${social.platform}`];
              const inputId = `${id}-social-${social.platform}`;
              return (
                <div key={social.platform} className="flex flex-col gap-1">
                  <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:gap-2">
                    <label
                      htmlFor={inputId}
                      className="text-[13px]/5 font-medium text-foreground md:w-24 md:shrink-0 md:font-normal md:text-soft-foreground"
                    >
                      {meta.label}
                    </label>
                    <Input
                      id={inputId}
                      data-nav-field={`social.${social.platform}`}
                      dir="ltr"
                      spellCheck={false}
                      autoCapitalize="none"
                      autoComplete="off"
                      placeholder={meta.placeholder}
                      value={social.url}
                      aria-invalid={socialError ? true : undefined}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateDraft((current) => ({
                          ...current,
                          socialLinks: current.socialLinks.map((item) =>
                            item.platform === social.platform
                              ? { ...item, url: value }
                              : item,
                          ),
                        }));
                      }}
                      className="h-8 flex-1 rounded-md px-2.5 font-mono text-[13px]"
                    />
                  </div>
                  {socialError ? (
                    <p className="text-xs/4 text-destructive md:ps-26">
                      {socialError}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="sticky bottom-0 z-10 mt-auto flex items-center justify-end gap-2 border-t border-border bg-card px-4 py-3 md:hidden">
        <p
          role="status"
          className="me-auto text-xs/4 text-muted-foreground empty:hidden"
        >
          {isDirty ? "Unsaved changes" : status}
        </p>
        {actionButtons}
      </div>

      <LinkEditDialog
        open={activeHeaderLink !== null}
        title="Edit header link"
        link={activeHeaderLink}
        targets={initial.targets}
        selectedLocale={selectedLocale}
        defaultLocale={defaultLocale}
        activeLanguage={activeLanguage}
        onOpenChange={(open) => {
          if (!open) setEditingHeaderKey(null);
        }}
        onChange={(patch) => {
          if (activeHeaderLink) updateHeaderLink(activeHeaderLink.key, patch);
        }}
        onMove={
          activeHeaderLink
            ? (offset) => {
                const index = draft.headerLinks.findIndex(
                  (item) => item.key === activeHeaderLink.key,
                );
                if (index !== -1) {
                  updateDraft((current) => ({
                    ...current,
                    headerLinks: moveInList(current.headerLinks, index, offset),
                  }));
                }
              }
            : undefined
        }
        canMoveUp={
          activeHeaderLink
            ? draft.headerLinks.findIndex(
                (item) => item.key === activeHeaderLink.key,
              ) > 0
            : false
        }
        canMoveDown={
          activeHeaderLink
            ? draft.headerLinks.findIndex(
                (item) => item.key === activeHeaderLink.key,
              ) <
              draft.headerLinks.length - 1
            : false
        }
        onRemove={() => {
          if (activeHeaderLink) removeHeaderLink(activeHeaderLink.key);
        }}
      />

      <LinkEditDialog
        open={activeFooterLinkEntry !== null && editingFooterLink !== null}
        title="Edit footer link"
        link={activeFooterLinkEntry}
        targets={initial.targets}
        selectedLocale={selectedLocale}
        defaultLocale={defaultLocale}
        activeLanguage={activeLanguage}
        onOpenChange={(open) => {
          if (!open) setEditingFooterLink(null);
        }}
        onChange={(patch) => {
          if (editingFooterLink) {
            updateFooterLink(
              editingFooterLink.columnKey,
              editingFooterLink.linkKey,
              patch,
            );
          }
        }}
        onRemove={() => {
          if (editingFooterLink) {
            removeFooterLink(
              editingFooterLink.columnKey,
              editingFooterLink.linkKey,
            );
          }
        }}
      />

      <Dialog
        open={activeColumn !== null}
        onOpenChange={(open) => {
          if (!open) setEditingColumnKey(null);
        }}
      >
        <DialogBackdrop className="bg-black/20 dark:bg-black/50" />
        <DialogContent className="fixed inset-0 m-auto flex h-fit max-h-[85svh] w-[calc(100%-2rem)] max-w-md flex-col gap-4 overflow-y-auto rounded-xl bg-popover p-5 text-popover-foreground shadow-edge-popover">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-base/6 font-medium">
              Footer column
            </DialogTitle>
            <DialogClose
              aria-label="Close"
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </DialogClose>
          </div>
          {activeColumn ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={`${id}-mobile-col-heading`}
                  className="text-[13px]/5 font-medium"
                >
                  {isDefaultLocale
                    ? "Heading"
                    : `Heading in ${activeLanguage?.label ?? selectedLocale}`}
                </label>
                <Input
                  id={`${id}-mobile-col-heading`}
                  lang={activeLanguage?.locale}
                  dir={activeLanguage?.direction}
                  placeholder={
                    isDefaultLocale ? "Shop" : activeColumn.heading || "Shop"
                  }
                  maxLength={60}
                  value={
                    isDefaultLocale
                      ? activeColumn.heading
                      : (activeColumn.headingLabels[selectedLocale] ?? "")
                  }
                  onChange={(event) =>
                    updateFooterColumnHeading(
                      activeColumn.key,
                      event.target.value,
                    )
                  }
                  className="h-8 rounded-md px-2.5 text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <p className="text-[13px]/5 font-medium">Links</p>
                {activeColumn.links.length === 0 ? (
                  <p className="text-xs/4 text-muted-foreground">
                    No links in this column yet.
                  </p>
                ) : (
                  <div className="flex flex-col divide-y divide-border rounded-md border border-border">
                    {activeColumn.links.map((link, linkIndex) => (
                      <div
                        key={link.key}
                        className={cn(
                          "flex items-center gap-2 px-3 py-2",
                          !link.isVisible && "opacity-55",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setEditingFooterLink({
                              columnKey: activeColumn.key,
                              linkKey: link.key,
                            })
                          }
                          className="flex min-w-0 flex-1 flex-col text-start"
                        >
                          <span className="truncate text-[13px]/5 font-medium">
                            {getDisplayLinkLabel(
                              link,
                              initial.targets,
                              selectedLocale,
                              defaultLocale,
                            )}
                          </span>
                          <span
                            dir="ltr"
                            className="truncate font-mono text-xs/4 text-muted-foreground"
                          >
                            {link.url || "/"}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${link.label || "link"} up`}
                          disabled={linkIndex === 0}
                          onClick={() =>
                            updateDraft((current) => ({
                              ...current,
                              footerColumns: current.footerColumns.map((col) =>
                                col.key === activeColumn.key
                                  ? {
                                      ...col,
                                      links: moveInList(
                                        col.links,
                                        linkIndex,
                                        -1,
                                      ),
                                    }
                                  : col,
                              ),
                            }))
                          }
                          className="inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground disabled:opacity-40"
                        >
                          <ArrowUpIcon
                            aria-hidden="true"
                            className="size-3.5"
                          />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${link.label || "link"} down`}
                          disabled={linkIndex === activeColumn.links.length - 1}
                          onClick={() =>
                            updateDraft((current) => ({
                              ...current,
                              footerColumns: current.footerColumns.map((col) =>
                                col.key === activeColumn.key
                                  ? {
                                      ...col,
                                      links: moveInList(
                                        col.links,
                                        linkIndex,
                                        1,
                                      ),
                                    }
                                  : col,
                              ),
                            }))
                          }
                          className="inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground disabled:opacity-40"
                        >
                          <ArrowDownIcon
                            aria-hidden="true"
                            className="size-3.5"
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {activeColumn.links.length < maxFooterLinksPerColumn ? (
                  <button
                    type="button"
                    onClick={() => addFooterLink(activeColumn.key, true)}
                    className="inline-flex items-center gap-1 self-start pt-1 text-[13px]/5 font-medium text-soft-foreground hover:text-foreground"
                  >
                    <PlusIcon aria-hidden="true" className="size-3.5" />
                    Add link
                  </button>
                ) : null}
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => removeFooterColumn(activeColumn.key)}
                >
                  Remove column
                </Button>
                <DialogClose render={<Button type="button" size="sm" />}>
                  Done
                </DialogClose>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface TargetPick {
  label: string;
  targetKind: NavigationLinkPayload["targetKind"];
  pageId: string | null;
  productId: string | null;
  collectionId: string | null;
  url: string;
}

function TargetPickerMenu({
  targets,
  onPick,
}: {
  targets: OwnerNavigation["targets"];
  onPick: (pick: TargetPick) => void;
}) {
  return (
    <Menu>
      <MenuTrigger
        aria-label="Choose link target"
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-card px-2 text-xs font-medium text-soft-foreground shadow-[inset_0_0_0_1px_var(--input)] transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span>Pick</span>
        <ChevronDownIcon aria-hidden="true" className="size-3.5" />
      </MenuTrigger>
      <MenuContent
        align="end"
        sideOffset={4}
        className="max-h-72 w-56 overflow-y-auto"
      >
        <MenuGroup>
          <MenuGroupLabel>Store</MenuGroupLabel>
          <MenuItem
            onSelect={() =>
              onPick({
                label: "Shop all",
                targetKind: "path",
                pageId: null,
                productId: null,
                collectionId: null,
                url: "/",
              })
            }
          >
            Shop all (/)
          </MenuItem>
          <MenuItem
            onSelect={() =>
              onPick({
                label: "Search",
                targetKind: "path",
                pageId: null,
                productId: null,
                collectionId: null,
                url: "/search",
              })
            }
          >
            Search (/search)
          </MenuItem>
        </MenuGroup>

        {targets.pages.length > 0 ? (
          <>
            <MenuSeparator />
            <MenuGroup>
              <MenuGroupLabel>Pages</MenuGroupLabel>
              {targets.pages.map((page) => (
                <MenuItem
                  key={page.id}
                  onSelect={() =>
                    onPick({
                      label: page.label,
                      targetKind: "page",
                      pageId: page.id,
                      productId: null,
                      collectionId: null,
                      url: page.path,
                    })
                  }
                >
                  <span className="truncate">{page.label}</span>
                </MenuItem>
              ))}
            </MenuGroup>
          </>
        ) : null}

        {targets.collections.length > 0 ? (
          <>
            <MenuSeparator />
            <MenuGroup>
              <MenuGroupLabel>Collections</MenuGroupLabel>
              {targets.collections.map((collection) => (
                <MenuItem
                  key={collection.id}
                  onSelect={() =>
                    onPick({
                      label: collection.label,
                      targetKind: "collection",
                      pageId: null,
                      productId: null,
                      collectionId: collection.id,
                      url: collection.path,
                    })
                  }
                >
                  <span className="truncate">{collection.label}</span>
                </MenuItem>
              ))}
            </MenuGroup>
          </>
        ) : null}

        {targets.products.length > 0 ? (
          <>
            <MenuSeparator />
            <MenuGroup>
              <MenuGroupLabel>Products</MenuGroupLabel>
              {targets.products.slice(0, 20).map((product) => (
                <MenuItem
                  key={product.id}
                  onSelect={() =>
                    onPick({
                      label: product.label,
                      targetKind: "product",
                      pageId: null,
                      productId: product.id,
                      collectionId: null,
                      url: product.path,
                    })
                  }
                >
                  <span className="truncate">{product.label}</span>
                </MenuItem>
              ))}
            </MenuGroup>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}

function LinkEditDialog({
  open,
  title,
  link,
  targets,
  selectedLocale,
  defaultLocale,
  activeLanguage,
  onOpenChange,
  onChange,
  onMove,
  canMoveUp,
  canMoveDown,
  onRemove,
}: {
  open: boolean;
  title: string;
  link: EditorLink | null;
  targets: OwnerNavigation["targets"];
  selectedLocale: string;
  defaultLocale: string;
  activeLanguage: StoreLanguage | undefined;
  onOpenChange: (open: boolean) => void;
  onChange: (patch: Partial<EditorLink>) => void;
  onMove?: (offset: -1 | 1) => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onRemove: () => void;
}) {
  const fieldId = useId();
  const isDefaultLocale = selectedLocale === defaultLocale;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="bg-black/20 dark:bg-black/50" />
      <DialogContent className="fixed inset-0 m-auto flex h-fit max-h-[85svh] w-[calc(100%-2rem)] max-w-md flex-col gap-4 overflow-y-auto rounded-xl bg-popover p-5 text-popover-foreground shadow-edge-popover">
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="text-base/6 font-medium">{title}</DialogTitle>
          <DialogClose
            aria-label="Close"
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </DialogClose>
        </div>

        {link ? (
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${fieldId}-label`}
                className="text-[13px]/5 font-medium"
              >
                {isDefaultLocale
                  ? "Label"
                  : `Label in ${activeLanguage?.label ?? selectedLocale}`}
              </label>
              <Input
                id={`${fieldId}-label`}
                lang={activeLanguage?.locale}
                dir={activeLanguage?.direction}
                placeholder={getLinkPlaceholder(
                  link,
                  targets,
                  selectedLocale,
                  defaultLocale,
                )}
                maxLength={80}
                value={getLinkInputValue(link, selectedLocale, defaultLocale)}
                onChange={(event) =>
                  onChange(
                    getLabelPatch(
                      link,
                      selectedLocale,
                      defaultLocale,
                      event.target.value,
                    ),
                  )
                }
                className="h-8 rounded-md px-2.5 text-[13px]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${fieldId}-url`}
                className="text-[13px]/5 font-medium"
              >
                Destination
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  id={`${fieldId}-url`}
                  dir="ltr"
                  spellCheck={false}
                  placeholder="/pages/shipping or https://…"
                  value={link.url}
                  onChange={(event) => {
                    const value = event.target.value;
                    onChange({
                      targetKind: value.startsWith("https://") ? "url" : "path",
                      pageId: null,
                      productId: null,
                      collectionId: null,
                      url: value,
                    });
                  }}
                  className="h-8 min-w-0 flex-1 rounded-md px-2.5 font-mono text-[13px]"
                />
                <TargetPickerMenu
                  targets={targets}
                  onPick={(picked) =>
                    onChange({
                      label: link.label || picked.label,
                      targetKind: picked.targetKind,
                      pageId: picked.pageId,
                      productId: picked.productId,
                      collectionId: picked.collectionId,
                      url: picked.url,
                    })
                  }
                />
              </div>
              <p className="text-xs/4 text-muted-foreground">
                Use a store path starting with / or an https:// link.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onChange({ isVisible: !link.isVisible })}
                >
                  {link.isVisible ? "Hide" : "Show"}
                </Button>
                {onMove ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Move link up"
                      disabled={!canMoveUp}
                      onClick={() => onMove(-1)}
                    >
                      <ArrowUpIcon aria-hidden="true" className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Move link down"
                      disabled={!canMoveDown}
                      onClick={() => onMove(1)}
                    >
                      <ArrowDownIcon aria-hidden="true" className="size-3.5" />
                    </Button>
                  </>
                ) : null}
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={onRemove}
                >
                  Remove
                </Button>
              </div>
              <DialogClose render={<Button type="button" size="sm" />}>
                Done
              </DialogClose>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
