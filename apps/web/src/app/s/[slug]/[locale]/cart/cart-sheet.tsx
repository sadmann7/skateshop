"use client";

import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from "@skateshop/ui/components/drawer";
import { CheckIcon, XIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { useCartCount } from "@/components/cart-provider";

import type { CartViewData } from "./cart-view-data";

import { CartView } from "./cart-view";

interface CartSheetProps {
  data: CartViewData;
  isRtl: boolean;
  cartHref: string;
  labels: Record<"title" | "close" | "view" | "added", string>;
}

export function CartSheet({ data, isRtl, cartHref, labels }: CartSheetProps) {
  const { sheetController, sheetAddedAt, setHasSheet } = useCartCount();
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const itemCount = data.lines.reduce((sum, line) => sum + line.quantity, 0);

  React.useEffect(() => {
    setHasSheet(true);
    return () => setHasSheet(false);
  }, [setHasSheet]);

  function close() {
    sheetController.close();
  }

  return (
    <Drawer
      controller={sheetController}
      swipeDirection={isRtl ? "left" : "right"}
    >
      <DrawerContent
        initialFocus={() => titleRef.current}
        className="w-full border-(--s-line) bg-(--s-background) text-(--s-foreground) data-[swipe-axis=x]:w-full data-[swipe-direction=left]:rounded-none data-[swipe-direction=left]:border-0 data-[swipe-direction=right]:rounded-none data-[swipe-direction=right]:border-0 data-[swipe-axis=x]:sm:max-w-md sm:data-[swipe-direction=left]:rounded-r-(--s-radius-tile) sm:data-[swipe-direction=left]:border-r sm:data-[swipe-direction=right]:rounded-l-(--s-radius-tile) sm:data-[swipe-direction=right]:border-l"
      >
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-(--s-line) ps-4 pe-2 md:h-16 md:ps-6 md:pe-4">
          <DrawerTitle
            ref={titleRef}
            tabIndex={-1}
            className="min-w-0 flex-1 truncate font-sans text-base/6 font-medium text-(--s-foreground) outline-none"
          >
            {labels.title}
          </DrawerTitle>
          <DrawerClose
            aria-label={labels.close}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-(--s-radius-button) text-(--s-foreground) transition-colors hover:bg-(--s-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
          >
            <XIcon aria-hidden="true" className="size-5" />
          </DrawerClose>
        </div>
        <AddedStatus
          key={sheetAddedAt}
          addedAt={sheetAddedAt}
          itemCount={itemCount}
        >
          {labels.added}
        </AddedStatus>
        <CartView
          variant="sheet"
          headingRef={titleRef}
          onNavigate={close}
          {...data}
          footer={
            <Link
              href={cartHref}
              onClick={close}
              className="self-center rounded-(--s-radius-badge) text-sm/5 text-(--s-foreground) underline underline-offset-4 transition-colors hover:text-(--s-body) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
            >
              {labels.view}
            </Link>
          }
        />
      </DrawerContent>
    </Drawer>
  );
}

interface AddedStatusProps {
  addedAt: number | null;
  itemCount: number;
  children: React.ReactNode;
}

function AddedStatus({ addedAt, itemCount, children }: AddedStatusProps) {
  const [addedCount] = React.useState(itemCount);
  const [hasCartChanged, setHasCartChanged] = React.useState(false);
  const [hasDelayPassed, setHasDelayPassed] = React.useState(false);
  if (!hasCartChanged && itemCount !== addedCount) setHasCartChanged(true);
  const isShown = hasDelayPassed && !hasCartChanged;

  React.useEffect(() => {
    if (addedAt === null) return;
    const timeout = setTimeout(() => setHasDelayPassed(true), 150);
    return () => clearTimeout(timeout);
  }, [addedAt]);

  return (
    <div
      className={
        isShown
          ? "flex shrink-0 items-center gap-2 px-4 pt-4 text-sm/5 text-(--s-body) md:px-6"
          : "sr-only"
      }
    >
      {isShown ? (
        <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
      ) : null}
      <p role="status">{isShown ? children : null}</p>
    </div>
  );
}
