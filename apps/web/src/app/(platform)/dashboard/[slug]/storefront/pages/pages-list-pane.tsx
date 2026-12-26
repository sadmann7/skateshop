import type { OwnerPageListItem } from "@skateshop/db/navigation";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

interface PagesListPaneProps {
  storeSlug: string;
  pages: OwnerPageListItem[];
  selectedPageId: string | null;
  hideOnMobile?: boolean;
}

function getPlacementStatus(page: OwnerPageListItem) {
  if (!page.isVisible) return "Hidden";
  if (page.inHeader && page.inFooter) return "In header and footer";
  if (page.inHeader) return "In header";
  if (page.inFooter) return "In footer";
  return "";
}

export function PagesListPane({
  storeSlug,
  pages,
  selectedPageId,
  hideOnMobile = false,
}: PagesListPaneProps) {
  const basePath = `/dashboard/${storeSlug}/storefront/pages`;

  return (
    <>
      <aside
        aria-label="Pages"
        className="hidden w-75 shrink-0 flex-col border-e border-border bg-card lg:flex"
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
          <h2 className="text-base/6 font-medium tracking-[-0.012em]">Pages</h2>
          <Button
            variant="outline"
            render={<Link href={`${basePath}/new`} />}
            className="h-8 rounded-md px-3 text-[13px]"
          >
            New page
          </Button>
        </div>

        <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
          {pages.length === 0 ? (
            <p className="px-3 py-4 text-[13px]/5 text-muted-foreground">
              No pages yet. Add About, Shipping or Returns.
            </p>
          ) : (
            pages.map((page) => {
              const isSelected = page.id === selectedPageId;
              const placement = getPlacementStatus(page);
              return (
                <Link
                  key={page.id}
                  href={`${basePath}/${page.id}`}
                  aria-current={isSelected ? "page" : undefined}
                  className={cn(
                    "flex flex-col rounded-md px-3 py-2 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    isSelected
                      ? "bg-secondary text-foreground"
                      : "hover:bg-secondary/60",
                    !page.isVisible && "opacity-65",
                  )}
                >
                  <span className="truncate text-[13px]/5 font-medium text-foreground">
                    {page.title || "Untitled page"}
                  </span>
                  <span className="truncate text-xs/4 text-muted-foreground">
                    <span dir="ltr" className="font-mono">
                      /pages/{page.slug}
                    </span>
                    {placement ? ` · ${placement}` : ""}
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </aside>

      {!hideOnMobile ? (
        <div className="flex flex-col gap-3 px-4 pt-3 pb-6 lg:hidden">
          <div className="flex flex-col overflow-hidden rounded-lg bg-card shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
            <div className="flex items-center justify-between gap-2 p-3">
              <h1 className="text-sm/5 font-medium">Pages</h1>
              <Button
                variant="outline"
                render={<Link href={`${basePath}/new`} />}
                className="h-7 rounded-md px-3 text-[13px]"
              >
                New page
              </Button>
            </div>
            {pages.length === 0 ? (
              <p className="border-t border-border px-3 py-4 text-[13px]/5 text-muted-foreground">
                No pages yet. Add About, Shipping or Returns.
              </p>
            ) : (
              pages.map((page) => {
                const placement = getPlacementStatus(page);
                return (
                  <Link
                    key={page.id}
                    href={`${basePath}/${page.id}`}
                    className={cn(
                      "flex min-h-14 items-center gap-2 border-t border-border px-3 py-2 transition-colors hover:bg-secondary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:-outline-offset-2 focus-visible:outline-none focus-visible:ring-inset",
                      !page.isVisible && "opacity-65",
                    )}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm/5 font-medium text-foreground">
                        {page.title || "Untitled page"}
                      </span>
                      <span className="truncate text-xs/4 text-muted-foreground">
                        <span dir="ltr" className="font-mono">
                          /pages/{page.slug}
                        </span>
                        {placement ? ` · ${placement}` : ""}
                      </span>
                    </span>
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                    />
                  </Link>
                );
              })
            )}
          </div>
          <p className="text-xs/4 text-muted-foreground">
            Pages live under /pages/ and can be linked from the header menu or a
            footer column.
          </p>
        </div>
      ) : null}
    </>
  );
}
