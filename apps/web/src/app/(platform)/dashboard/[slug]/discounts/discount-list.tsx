"use client";

import type { DiscountCodeListItem } from "@skateshop/db/discounts";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@skateshop/ui/components/alert-dialog";
import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { cn } from "@skateshop/ui/lib/utils";
import { EllipsisIcon, PlusIcon, TicketPercentIcon } from "lucide-react";
import { useState, useSyncExternalStore, useTransition } from "react";

import type { StoreLanguage } from "@/lib/locales";

import {
  type DiscountStatus,
  discountStatusLabels,
  formatDiscountValue,
  getDiscountStatus,
} from "@/lib/discount-codes";
import { formatPrice } from "@/lib/format";

import {
  deleteDiscountAction,
  type DiscountActionResult,
  endDiscountAction,
} from "./actions";
import { DiscountForm } from "./discount-form";

const dialogClassName =
  "fixed inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-popover p-6 text-foreground shadow-edge-popover transition-[opacity,scale] duration-150 data-ending-style:scale-96 data-starting-style:scale-96 motion-reduce:transition-none";

const statusDots: Record<DiscountStatus, string> = {
  active: "bg-success",
  usedUp: "bg-warning",
  expired: "bg-muted-foreground",
  ended: "bg-muted-foreground",
};

function subscribe() {
  return () => {};
}

function useTimeZone() {
  return useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "UTC",
  );
}

function formatDay(date: Date, now: Date, timeZone: string) {
  const lastDay = new Date(date.getTime() - 1);
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    ...(lastDay.getUTCFullYear() === now.getUTCFullYear()
      ? {}
      : { year: "numeric" }),
  }).format(lastDay);
}

interface DiscountListProps {
  slug: string;
  currency: string;
  language?: StoreLanguage;
  discounts: DiscountCodeListItem[];
  now: Date;
}

type Confirming = { kind: "end" | "delete"; discount: DiscountCodeListItem };

export function DiscountList({
  slug,
  currency,
  language,
  discounts,
  now,
}: DiscountListProps) {
  const timeZone = useTimeZone();
  const [editing, setEditing] = useState<DiscountCodeListItem | null>(null);
  const [confirming, setConfirming] = useState<Confirming | null>(null);

  if (discounts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <TicketPercentIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="flex max-w-sm flex-col gap-1">
          <h2 className="text-sm font-medium text-foreground">
            No discount codes yet
          </h2>
          <p className="text-sm leading-5 text-muted-foreground">
            Make a code for a sale or a regular. Buyers enter it in their cart,
            and it shows on their order.
          </p>
        </div>
        <NewDiscountButton
          slug={slug}
          currency={currency}
          language={language}
        />
      </div>
    );
  }

  return (
    <section aria-labelledby="discount-codes-heading">
      <h2 id="discount-codes-heading" className="sr-only">
        Discount codes
      </h2>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div
          aria-hidden="true"
          className="hidden h-9 grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_5.5rem_6.5rem_2rem] items-center gap-4 border-b px-4 text-xs text-muted-foreground sm:grid"
        >
          <span>Code</span>
          <span>Conditions</span>
          <span className="text-end">Uses</span>
          <span>Status</span>
          <span />
        </div>
        <ul className="flex flex-col divide-y">
          {discounts.map((discount) => {
            const status = getDiscountStatus(discount, now);
            const conditions = [
              discount.minimumAmount !== null
                ? `Orders from ${formatPrice(discount.minimumAmount, discount.currency, "en")}`
                : null,
              discount.expiresAt
                ? `${status === "expired" ? "Ended" : "Through"} ${formatDay(discount.expiresAt, now, timeZone)}`
                : null,
            ].filter(Boolean);

            return (
              <li
                key={discount.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_5.5rem_6.5rem_2rem] sm:py-2.5"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span
                    className={cn(
                      "truncate font-mono text-[0.8125rem] leading-5 font-medium",
                      status === "active"
                        ? "text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {discount.code}
                  </span>
                  <span className="text-xs leading-4 text-muted-foreground">
                    {formatDiscountValue(discount)}
                  </span>
                </div>
                <span className="col-start-1 text-[0.8125rem] leading-5 text-muted-foreground sm:col-start-auto sm:truncate">
                  {conditions.length > 0 ? conditions.join(" · ") : "Any order"}
                </span>
                <span className="col-start-1 font-mono text-xs leading-5 text-muted-foreground tabular-nums sm:col-start-auto sm:text-end sm:text-[0.8125rem]">
                  <span className="text-foreground">
                    {discount.uses.toLocaleString("en-US")}
                  </span>
                  {discount.maxRedemptions !== null
                    ? ` / ${discount.maxRedemptions.toLocaleString("en-US")}`
                    : null}
                  <span className="sm:sr-only">
                    {discount.uses === 1 && discount.maxRedemptions === null
                      ? " use"
                      : " uses"}
                  </span>
                </span>
                <span className="col-start-2 row-start-1 inline-flex items-center gap-1.5 justify-self-end text-[0.8125rem] leading-4 text-muted-foreground sm:col-start-auto sm:row-start-auto sm:justify-self-start">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      statusDots[status],
                    )}
                  />
                  {discountStatusLabels[status]}
                </span>
                <div className="col-start-2 row-span-2 row-start-2 justify-self-end sm:col-start-auto sm:row-span-1 sm:row-start-auto">
                  <Menu>
                    <MenuTrigger
                      aria-label={`Actions for ${discount.code}`}
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-open:bg-muted data-open:text-foreground"
                    >
                      <EllipsisIcon aria-hidden="true" className="size-4" />
                    </MenuTrigger>
                    <MenuContent align="end" className="min-w-40">
                      <MenuItem
                        disabled={status === "ended"}
                        onSelect={() => setEditing(discount)}
                      >
                        Edit
                      </MenuItem>
                      <MenuItem
                        disabled={status === "ended"}
                        onSelect={() =>
                          setConfirming({ kind: "end", discount })
                        }
                      >
                        End code
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem
                        className="text-destructive"
                        onSelect={() =>
                          setConfirming({ kind: "delete", discount })
                        }
                      >
                        Delete
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogBackdrop />
        <DialogContent className={dialogClassName}>
          {editing ? (
            <DiscountForm
              slug={slug}
              currency={currency}
              language={language}
              discount={editing}
              onSaved={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDiscountDialog
        confirming={confirming}
        onClose={() => setConfirming(null)}
        onConfirm={(target) =>
          target.kind === "end"
            ? endDiscountAction(slug, target.discount.id)
            : deleteDiscountAction(slug, target.discount.id)
        }
      />
    </section>
  );
}

interface ConfirmDiscountDialogProps {
  confirming: Confirming | null;
  onClose: () => void;
  onConfirm: (target: Confirming) => Promise<DiscountActionResult>;
}

function ConfirmDiscountDialog({
  confirming,
  onClose,
  onConfirm,
}: ConfirmDiscountDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [shown, setShown] = useState(confirming);
  if (confirming && confirming !== shown) {
    setShown(confirming);
    setError(null);
  }
  const target = confirming ?? shown;
  const code = target?.discount.code ?? "";
  const isDelete = target?.kind === "delete";

  return (
    <AlertDialog
      open={confirming !== null}
      onOpenChange={(open) => {
        if (!open && !isPending) onClose();
      }}
    >
      <AlertDialogBackdrop />
      <AlertDialogContent>
        <div className="flex flex-col gap-1.5">
          <AlertDialogTitle>
            {isDelete ? `Delete ${code}?` : `End ${code}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isDelete
              ? "Buyers can no longer use it, and it leaves this list. Orders that used it keep the discount they got."
              : "Buyers can no longer use it. It stays in the list with its uses, and you can delete it later."}
          </AlertDialogDescription>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogClose
            disabled={isPending}
            render={<Button type="button" variant="outline" />}
          >
            Cancel
          </AlertDialogClose>
          <Button
            type="button"
            variant={isDelete ? "destructive" : "default"}
            disabled={isPending}
            onClick={() => {
              if (!target) return;
              startTransition(async () => {
                const result = await onConfirm(target);
                if (result.error) setError(result.error);
                else onClose();
              });
            }}
          >
            {isDelete ? "Delete code" : "End code"}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

interface NewDiscountButtonProps {
  slug: string;
  currency: string;
  language?: StoreLanguage;
}

export function NewDiscountButton({
  slug,
  currency,
  language,
}: NewDiscountButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        New code
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent className={dialogClassName}>
        <DiscountForm
          slug={slug}
          currency={currency}
          language={language}
          onSaved={() => setIsOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
