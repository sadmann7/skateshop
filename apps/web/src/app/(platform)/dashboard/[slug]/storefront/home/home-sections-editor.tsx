"use client";

import {
  maxStoreSections,
  normalizeSectionLink,
  type OwnerStoreSection,
  type SectionProductOption,
  type StoreSectionKind,
} from "@skateshop/db/sections";
import { Button } from "@skateshop/ui/components/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import {
  Sortable,
  SortableHandle,
  SortableItem,
} from "@skateshop/ui/components/sortable";
import { cn } from "@skateshop/ui/lib/utils";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  GripVerticalIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import type { Locale } from "@/lib/locales";

import { useLeaveGuard } from "@/hooks/use-leave-guard";

import { StorefrontSubnavMobile } from "../storefront-subnav";
import { publishHomeSectionsAction } from "./actions";
import { SectionForm } from "./section-form";
import {
  createBlankSection,
  getSectionSummary,
  sectionKindLabels,
  sectionKindOptions,
} from "./section-meta";

interface HomeSectionsEditorProps {
  slug: string;
  storeName: string;
  storeDescription: string | null;
  storeUrl: string;
  defaultLocale: Locale;
  locales: Locale[];
  initialSections: OwnerStoreSection[];
  productOptions: SectionProductOption[];
  activeProductCount: number;
}

function serializeSections(sections: OwnerStoreSection[]) {
  return JSON.stringify(sections);
}

function findInvalidLinkError(sections: OwnerStoreSection[]) {
  for (const section of sections) {
    if (
      (section.kind === "announcement_bar" ||
        section.kind === "image_with_text") &&
      section.settings.link &&
      normalizeSectionLink(section.settings.link) === undefined
    ) {
      return `Fix the link in ${sectionKindLabels[section.kind]} before publishing.`;
    }
  }
  return null;
}

export function HomeSectionsEditor({
  slug,
  storeName,
  storeDescription,
  storeUrl,
  defaultLocale,
  locales,
  initialSections,
  productOptions,
  activeProductCount,
}: HomeSectionsEditorProps) {
  const router = useRouter();
  const listId = useId();
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(initialSections);
  const [draft, setDraft] = useState(initialSections);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSections[0]?.id ?? null,
  );
  const [isMobileFormOpen, setIsMobileFormOpen] = useState(false);
  const [activeLocale, setActiveLocale] = useState<Locale>(defaultLocale);
  const [isUploading, setIsUploading] = useState(false);
  const [imageProofs, setImageProofs] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const hasChanges = serializeSections(draft) !== serializeSections(saved);
  useLeaveGuard(hasChanges && !isPending);

  const selectedSection =
    draft.find((section) => section.id === selectedId) ?? draft[0] ?? null;
  const effectiveSelectedId = selectedSection?.id ?? null;
  const sectionIds = draft.map((section) => section.id);
  const isAtLimit = draft.length >= maxStoreSections;

  function clearFeedback() {
    setError("");
    setStatus("");
  }

  function onReorder(nextOrder: string[]) {
    clearFeedback();
    setDraft((current) => {
      const byId = new Map(current.map((item) => [item.id, item]));
      return nextOrder.flatMap((id) => {
        const item = byId.get(id);
        return item ? [item] : [];
      });
    });
  }

  function onAddSection(kind: StoreSectionKind) {
    if (isAtLimit) return;
    clearFeedback();
    const created = createBlankSection(kind);
    setDraft((current) =>
      kind === "announcement_bar"
        ? [created, ...current]
        : [...current, created],
    );
    setSelectedId(created.id);
    setIsMobileFormOpen(true);
  }

  function onToggleHidden(sectionId: string) {
    clearFeedback();
    setDraft((current) =>
      current.map((section) =>
        section.id === sectionId
          ? { ...section, isHidden: !section.isHidden }
          : section,
      ),
    );
  }

  function sectionRowId(sectionId: string) {
    return `${listId}-row-${sectionId}`;
  }

  function onDeleteSection(sectionId: string) {
    if (draft.length <= 1) return;
    clearFeedback();
    const index = draft.findIndex((section) => section.id === sectionId);
    const removed = draft[index];
    const next = draft.filter((section) => section.id !== sectionId);
    setDraft(next);
    const neighbor = next[index] ?? next[index - 1] ?? null;
    setSelectedId(neighbor?.id ?? null);
    setIsMobileFormOpen(false);
    if (removed) setStatus(`${sectionKindLabels[removed.kind]} removed.`);
    if (neighbor) {
      const targetId = sectionRowId(neighbor.id);
      requestAnimationFrame(() => {
        document.getElementById(targetId)?.focus();
      });
    }
  }

  function onImageProof(url: string, key: string, proof: string) {
    setImageProofs((current) => ({
      ...current,
      [`${url}\0${key}`]: proof,
    }));
  }

  function onUpdateSelected(
    updater: (current: OwnerStoreSection) => OwnerStoreSection,
  ) {
    if (!effectiveSelectedId) return;
    clearFeedback();
    setDraft((current) =>
      current.map((section) =>
        section.id === effectiveSelectedId ? updater(section) : section,
      ),
    );
  }

  function onPublish() {
    if (draft.length === 0) {
      setError("Keep at least one section on your home page.");
      return;
    }
    const linkError = findInvalidLinkError(draft);
    if (linkError) {
      setError(linkError);
      return;
    }
    setError("");
    setStatus("");
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof publishHomeSectionsAction>>;
      try {
        result = await publishHomeSectionsAction(slug, draft, imageProofs);
      } catch {
        setError(
          "Changes couldn't be published. Reload the page and try again.",
        );
        return;
      }
      if (result.error || !result.sections) {
        setError(result.error ?? "Changes couldn't be published.");
        return;
      }
      const selectedIndex = draft.findIndex(
        (section) => section.id === effectiveSelectedId,
      );
      setSaved(result.sections);
      setDraft(result.sections);
      if (selectedIndex >= 0 && result.sections[selectedIndex]) {
        setSelectedId(result.sections[selectedIndex].id);
      } else {
        setSelectedId(result.sections[0]?.id ?? null);
      }
      setStatus("Published.");
      router.refresh();
    });
  }

  function getItemLabel(sectionId: string) {
    const section = draft.find((item) => item.id === sectionId);
    if (!section) return undefined;
    const summary = getSectionSummary(
      section,
      defaultLocale,
      storeName,
      activeProductCount,
    );
    return `${sectionKindLabels[section.kind]}, ${summary}`;
  }

  function renderAddSectionMenu(triggerClassName?: string) {
    return (
      <Menu>
        <MenuTrigger
          disabled={isAtLimit}
          className={cn(
            "inline-flex cursor-pointer items-center justify-center rounded-md bg-card px-3 text-[13px] font-medium whitespace-nowrap text-foreground shadow-[0_0_0_1px_var(--border)] transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            triggerClassName,
          )}
        >
          Add section
        </MenuTrigger>
        <MenuContent align="end" sideOffset={6} className="w-80 rounded-lg p-1">
          {sectionKindOptions.map((option) => (
            <MenuItem
              key={option.kind}
              onSelect={() => onAddSection(option.kind)}
              className="flex flex-col items-start gap-0.5 rounded-md px-2 py-1.5"
            >
              <span className="text-[13px]/5 font-medium text-foreground">
                {option.label}
              </span>
              <span className="text-xs/4 text-muted-foreground">
                {option.description}
              </span>
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
    );
  }

  const footerActions = (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 text-xs/4">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : status ? (
          <p role="status" className="text-success">
            {status}
          </p>
        ) : hasChanges ? (
          <p className="text-muted-foreground">Unpublished changes</p>
        ) : null}
      </div>
      <div className="ms-auto flex shrink-0 items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-8 rounded-md px-3 text-[13px] font-medium"
          render={<a href={storeUrl} target="_blank" rel="noreferrer" />}
        >
          Preview store ↗
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={isPending || isUploading}
          onClick={onPublish}
          className="h-8 rounded-md px-3 text-[13px] font-medium"
        >
          {isPending ? "Publishing…" : "Publish"}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {!isMobileFormOpen ? <StorefrontSubnavMobile slug={slug} /> : null}

      <div className="flex min-w-0 flex-1 flex-col lg:flex-row">
        <section
          aria-label="Home page sections"
          className={cn(
            "flex min-w-0 flex-1 flex-col lg:w-105 lg:flex-none lg:shrink-0 lg:border-e lg:border-border lg:bg-card",
            isMobileFormOpen && "hidden lg:flex",
          )}
        >
          <div className="hidden h-14 shrink-0 items-center justify-between border-b border-border px-5 lg:flex">
            <h1 className="text-base/6 font-medium tracking-[-0.012em]">
              Home page
            </h1>
            {renderAddSectionMenu("h-8")}
          </div>

          <div className="flex flex-1 flex-col gap-3 px-4 pt-3 pb-5 lg:gap-0 lg:p-0">
            <div className="overflow-clip rounded-lg bg-card shadow-[0_0_0_1px_var(--border)] lg:overflow-visible lg:rounded-none lg:bg-transparent lg:shadow-none">
              <div className="flex items-center justify-between p-3 lg:hidden">
                <h2 className="text-sm/5 font-medium text-foreground">
                  Sections
                </h2>
                {renderAddSectionMenu("h-7")}
              </div>

              {draft.length > 0 ? (
                <Sortable
                  aria-label="Home page sections"
                  orientation="vertical"
                  value={sectionIds}
                  onValueChange={onReorder}
                  getItemLabel={getItemLabel}
                  className="flex flex-col divide-y divide-border border-t border-border lg:gap-0.5 lg:divide-y-0 lg:border-t-0 lg:p-2"
                >
                  {({ order }) =>
                    order.map((sectionId) => {
                      const section = draft.find(
                        (item) => item.id === sectionId,
                      );
                      if (!section) return null;
                      const isSelected = section.id === effectiveSelectedId;
                      const kindLabel = sectionKindLabels[section.kind];
                      const summary = getSectionSummary(
                        section,
                        defaultLocale,
                        storeName,
                        activeProductCount,
                      );

                      return (
                        <SortableItem
                          key={section.id}
                          value={section.id}
                          className={cn(
                            "relative flex min-h-14 scroll-mb-16 items-center gap-2.5 bg-card px-3 transition-colors select-none data-dragging:z-10 data-dragging:[translate:var(--drag-x,0)_var(--drag-y,0)] data-dragging:rounded-md data-dragging:bg-card data-dragging:shadow-edge-popover data-moving:ring-2 data-moving:ring-ring lg:min-h-12 lg:rounded-md lg:bg-transparent",
                            isSelected && "lg:bg-secondary",
                          )}
                        >
                          <SortableHandle
                            value={section.id}
                            aria-label={`Reorder ${kindLabel}`}
                            className="flex size-7 shrink-0 cursor-grab items-center justify-center rounded-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
                          >
                            <GripVerticalIcon
                              aria-hidden="true"
                              className="size-4"
                            />
                          </SortableHandle>

                          <button
                            id={sectionRowId(section.id)}
                            type="button"
                            aria-current={isSelected ? "true" : undefined}
                            onClick={() => {
                              setSelectedId(section.id);
                              setIsMobileFormOpen(true);
                            }}
                            className={cn(
                              "flex min-w-0 flex-1 cursor-pointer flex-col py-2 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                              section.isHidden && "opacity-55",
                            )}
                          >
                            <span className="truncate text-sm/5 font-medium text-foreground lg:text-[13px]/4.5">
                              {kindLabel}
                            </span>
                            <span className="truncate text-xs/4 text-muted-foreground">
                              {summary}
                            </span>
                          </button>

                          {section.isHidden ? (
                            <span className="inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-[11px]/5 font-medium text-muted-foreground shadow-[0_0_0_1px_var(--border)]">
                              Hidden
                            </span>
                          ) : null}

                          <button
                            type="button"
                            aria-label={`${section.isHidden ? "Show" : "Hide"} ${kindLabel}`}
                            onClick={() => onToggleHidden(section.id)}
                            className="hidden shrink-0 cursor-pointer rounded-sm px-1.5 py-1 text-xs/4 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:inline-flex"
                          >
                            {section.isHidden ? "Show" : "Hide"}
                          </button>

                          <ChevronRightIcon
                            aria-hidden="true"
                            className="size-4 shrink-0 text-muted-foreground lg:hidden"
                          />
                        </SortableItem>
                      );
                    })
                  }
                </Sortable>
              ) : (
                <div className="border-t border-border p-5 text-sm/5 text-muted-foreground lg:border-t-0">
                  No sections yet. Use Add section to build your home page.
                </div>
              )}
            </div>

            <p className="text-xs/4 text-muted-foreground lg:px-5 lg:py-2">
              <span className="hidden lg:inline">
                Drag to reorder. The header and footer stay where they are.
              </span>
              <span className="lg:hidden">
                Hold and drag ⋮⋮ to reorder. The header and footer stay where
                they are.
              </span>
            </p>
          </div>

          <div className="sticky bottom-0 mt-auto border-t border-border bg-card px-4 py-3 lg:hidden">
            {footerActions}
          </div>
        </section>

        <section
          aria-label="Section settings"
          className={cn(
            "flex min-w-0 flex-1 flex-col bg-card",
            !isMobileFormOpen && "hidden lg:flex",
          )}
        >
          {selectedSection ? (
            <>
              <div className="flex h-13 shrink-0 items-center justify-between border-b border-border px-4 lg:h-14 lg:px-5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsMobileFormOpen(false)}
                    className="-ms-1.5 inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-[15px]/5 font-medium text-foreground transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:hidden"
                  >
                    <ChevronLeftIcon
                      aria-hidden="true"
                      className="size-4 text-muted-foreground"
                    />
                    <span className="truncate">
                      {sectionKindLabels[selectedSection.kind]}
                    </span>
                  </button>
                  <h2 className="hidden truncate text-base/6 font-medium tracking-[-0.012em] lg:block">
                    {sectionKindLabels[selectedSection.kind]}
                  </h2>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleHidden(selectedSection.id)}
                    className="inline-flex cursor-pointer items-center rounded-md px-1.5 py-1 text-[13px]/5 text-soft-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:hidden"
                  >
                    {selectedSection.isHidden ? "Show" : "Hide"}
                  </button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onToggleHidden(selectedSection.id)}
                    className="hidden h-8 rounded-md px-3 text-[13px] font-medium lg:inline-flex"
                  >
                    {selectedSection.isHidden ? "Show" : "Hide"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={draft.length <= 1}
                    title={
                      draft.length <= 1
                        ? "Keep at least one section; hide it instead."
                        : undefined
                    }
                    onClick={() => onDeleteSection(selectedSection.id)}
                    className="hidden h-8 rounded-md px-3 text-[13px] font-medium lg:inline-flex"
                  >
                    Delete
                  </Button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 lg:p-5">
                <SectionForm
                  key={selectedSection.id}
                  storeSlug={slug}
                  storeName={storeName}
                  storeDescription={storeDescription}
                  section={selectedSection}
                  locales={locales}
                  defaultLocale={defaultLocale}
                  activeLocale={activeLocale}
                  onActiveLocaleChange={setActiveLocale}
                  productOptions={productOptions}
                  activeProductCount={activeProductCount}
                  isBusy={isPending}
                  onChange={onUpdateSelected}
                  onImageProof={onImageProof}
                  onUploadingChange={setIsUploading}
                />
              </div>

              <div className="sticky bottom-0 mt-auto border-t border-border bg-card px-4 py-3 lg:px-5">
                <div className="hidden lg:block">{footerActions}</div>
                <div className="flex items-center justify-end gap-2 lg:hidden">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={draft.length <= 1}
                    onClick={() => onDeleteSection(selectedSection.id)}
                    className="h-8 rounded-md px-3 text-[13px] font-medium"
                  >
                    Delete
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsMobileFormOpen(false)}
                    className="h-8 rounded-md px-3 text-[13px] font-medium"
                  >
                    Done
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
                <p className="text-sm/5 font-medium text-foreground">
                  No section selected
                </p>
                <p className="max-w-xs text-xs/4.5 text-muted-foreground">
                  Add a section on the left to start building your store&apos;s
                  home page.
                </p>
              </div>
              <div className="sticky bottom-0 mt-auto border-t border-border bg-card px-5 py-3">
                {footerActions}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
