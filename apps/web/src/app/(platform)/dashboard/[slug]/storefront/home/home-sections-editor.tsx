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
import { useId, useRef, useState, useTransition } from "react";

import type { Locale } from "@/lib/locales";
import type { StoreColorMode } from "@/lib/store-styles";

import { useLeaveGuard } from "@/hooks/use-leave-guard";

import { EditorBarActions, EditorBarPreview } from "../editor-frame";
import { PublishControls } from "../publish-controls";
import {
  PreviewControls,
  StorePreview,
  usePreviewSettings,
} from "../style-preview";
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
  storePath: string;
  colorMode: StoreColorMode;
  defaultLocale: Locale;
  locales: Locale[];
  initialSections: OwnerStoreSection[];
  productOptions: SectionProductOption[];
  activeProductCount: number;
}

function serializeSections(sections: OwnerStoreSection[]) {
  return JSON.stringify(sections);
}

function countSectionChanges(
  draft: OwnerStoreSection[],
  saved: OwnerStoreSection[],
) {
  const savedById = new Map(saved.map((section) => [section.id, section]));
  const draftIds = new Set(draft.map((section) => section.id));
  const changed = draft.filter((section) => {
    const before = savedById.get(section.id);
    return !before || JSON.stringify(before) !== JSON.stringify(section);
  }).length;
  const removed = saved.filter((section) => !draftIds.has(section.id)).length;
  const keptOrder = (sections: OwnerStoreSection[]) =>
    sections
      .filter(
        (section) => savedById.has(section.id) && draftIds.has(section.id),
      )
      .map((section) => section.id)
      .join();
  const isReordered = keptOrder(draft) !== keptOrder(saved);
  return changed + removed + (isReordered ? 1 : 0);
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
  storePath,
  colorMode,
  defaultLocale,
  locales,
  initialSections,
  productOptions,
  activeProductCount,
}: HomeSectionsEditorProps) {
  const router = useRouter();
  const listId = useId();
  const addSectionTriggerRef = useRef<HTMLButtonElement>(null);
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(initialSections);
  const [draft, setDraft] = useState(initialSections);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSections[0]?.id ?? null,
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [publishCount, setPublishCount] = useState(0);
  const [activeLocale, setActiveLocale] = useState<Locale>(defaultLocale);
  const [isUploading, setIsUploading] = useState(false);
  const [imageProofs, setImageProofs] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const hasChanges = serializeSections(draft) !== serializeSections(saved);
  const changeCount = hasChanges ? countSectionChanges(draft, saved) || 1 : 0;
  const previewSettings = usePreviewSettings({
    colorMode,
    defaultLocale,
    locales,
  });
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
    setIsFormOpen(true);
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

  const backButtonId = `${listId}-back`;

  function openForm(sectionId: string) {
    setSelectedId(sectionId);
    setIsFormOpen(true);
    requestAnimationFrame(() => {
      document.getElementById(backButtonId)?.focus();
    });
  }

  function closeForm() {
    setIsFormOpen(false);
    if (!effectiveSelectedId) return;
    const targetId = sectionRowId(effectiveSelectedId);
    requestAnimationFrame(() => {
      document.getElementById(targetId)?.focus();
    });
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
    setIsFormOpen(false);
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
      setPublishCount((count) => count + 1);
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
          ref={addSectionTriggerRef}
          disabled={isAtLimit}
          className={cn(
            "inline-flex cursor-pointer items-center justify-center rounded-md bg-card px-3 text-[13px] font-medium whitespace-nowrap text-foreground shadow-[0_0_0_1px_var(--border)] transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            triggerClassName,
          )}
        >
          Add section
        </MenuTrigger>
        <MenuContent
          align="end"
          sideOffset={6}
          finalFocus={() => {
            const backButton = document.getElementById(backButtonId);
            return backButton?.checkVisibility()
              ? backButton
              : addSectionTriggerRef.current;
          }}
          className="w-80 rounded-lg p-1"
        >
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

  return (
    <div className="flex min-w-0 flex-1">
      <EditorBarPreview>
        <PreviewControls settings={previewSettings} />
      </EditorBarPreview>
      <EditorBarActions>
        <PublishControls
          changeCount={changeCount}
          isPending={isPending}
          isPublishDisabled={isUploading}
          onPublish={onPublish}
        />
      </EditorBarActions>

      <div className="flex w-full min-w-0 flex-col lg:w-95 lg:shrink-0 lg:border-e lg:border-border lg:bg-card">
        <p
          role="alert"
          className="mx-4 mt-3 rounded-md bg-destructive/10 px-3 py-2 text-xs/4 text-destructive empty:hidden"
        >
          {error}
        </p>
        <p role="status" className="sr-only">
          {status}
        </p>

        <section
          aria-label="Home page sections"
          className={cn("flex min-w-0 flex-1 flex-col", isFormOpen && "hidden")}
        >
          <div className="flex h-13 shrink-0 items-center justify-between border-b border-border px-4">
            <h1 className="text-[15px]/5 font-medium tracking-[-0.012em]">
              Sections
            </h1>
            {renderAddSectionMenu("h-8")}
          </div>

          {draft.length > 0 ? (
            <Sortable
              aria-label="Home page sections"
              orientation="vertical"
              value={sectionIds}
              onValueChange={onReorder}
              getItemLabel={getItemLabel}
              className="flex flex-col gap-0.5 p-2"
            >
              {({ order }) =>
                order.map((sectionId) => {
                  const section = draft.find((item) => item.id === sectionId);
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
                      className="relative flex min-h-12 items-center gap-2 rounded-md bg-card ps-1 pe-2 transition-colors select-none hover:bg-secondary/60 data-dragging:z-10 data-dragging:[translate:var(--drag-x,0)_var(--drag-y,0)] data-dragging:bg-card data-dragging:shadow-edge-popover data-moving:ring-2 data-moving:ring-ring"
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
                        onClick={() => openForm(section.id)}
                        className={cn(
                          "flex min-w-0 flex-1 cursor-pointer flex-col py-2 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          section.isHidden && "opacity-55",
                        )}
                      >
                        <span className="truncate text-[13px]/4.5 font-medium text-foreground">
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
                        className="inline-flex shrink-0 cursor-pointer rounded-sm px-1.5 py-1 text-xs/4 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        {section.isHidden ? "Show" : "Hide"}
                      </button>

                      <ChevronRightIcon
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                      />
                    </SortableItem>
                  );
                })
              }
            </Sortable>
          ) : (
            <div className="p-5 text-sm/5 text-muted-foreground">
              No sections yet. Use Add section to build your home page.
            </div>
          )}

          <p className="px-4 py-2 text-xs/4 text-muted-foreground">
            Drag ⋮⋮ to reorder. The header and footer stay where they are.
          </p>
        </section>

        <section
          aria-label="Section settings"
          className={cn(
            "flex min-w-0 flex-1 flex-col",
            !isFormOpen && "hidden",
          )}
        >
          {selectedSection ? (
            <>
              <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border ps-2.5 pe-4">
                <button
                  type="button"
                  aria-label={`Back to sections from ${sectionKindLabels[selectedSection.kind]}`}
                  id={backButtonId}
                  onClick={closeForm}
                  className="inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-[15px]/5 font-medium text-foreground transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <ChevronLeftIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                  />
                  <span className="truncate">
                    {sectionKindLabels[selectedSection.kind]}
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onToggleHidden(selectedSection.id)}
                    className="h-7 rounded-md px-2.5 text-[13px] font-medium"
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
                    className="h-7 rounded-md px-2.5 text-[13px] font-medium"
                  >
                    Delete
                  </Button>
                </div>
              </div>

              <div className="flex-1 p-4">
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
            </>
          ) : null}
        </section>
      </div>

      <div className="hidden min-w-0 flex-1 lg:flex">
        <div className="sticky top-14 flex h-[calc(100svh-3.5rem)] w-full flex-col p-5">
          <StorePreview
            storePath={storePath}
            defaultLocale={defaultLocale}
            settings={previewSettings}
            reloadKey={publishCount}
            className="flex-1"
          >
            {hasChanges ? (
              <p className="text-xs/4 text-muted-foreground">
                The preview shows the published home page. Publish to see your
                changes.
              </p>
            ) : null}
          </StorePreview>
        </div>
      </div>
    </div>
  );
}
