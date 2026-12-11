export const cartLayout = {
  pageMain:
    "mx-auto grid w-full max-w-360 flex-1 content-start items-start gap-4 bg-(--s-background) px-4 pt-6 pb-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_23.75rem] lg:gap-x-16 lg:px-12 lg:pt-14 lg:pb-24",
  pageItemsColumn: "flex flex-col gap-2 lg:gap-6",
  pageHeading:
    "s-heading text-[28px]/8.5 text-(--s-foreground) lg:text-[32px]/10",
  pageList:
    "flex flex-col divide-y divide-(--s-line) border-y border-(--s-line)",
  pageLine: "flex items-start gap-3 py-4 lg:gap-5 lg:py-6",
  pageThumb:
    "relative flex h-22 w-18 shrink-0 items-center justify-center overflow-hidden rounded-(--s-radius-button) bg-(--s-tile) shadow-(--s-tile-shadow-phone) lg:h-30 lg:w-24 lg:rounded-(--s-radius-tile)",
  pageSummaryPanel:
    "flex flex-col gap-3 rounded-(--s-radius-tile) bg-(--s-subtle) p-4 shadow-(--s-panel-ring) lg:sticky lg:top-24 lg:gap-4 lg:p-6",
} as const;
