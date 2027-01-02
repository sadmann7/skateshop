"use client";

import { getItemsRefundAmount } from "@skateshop/db/refund-amount";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@skateshop/ui/components/alert-dialog";
import { Button } from "@skateshop/ui/components/button";
import { Checkbox } from "@skateshop/ui/components/checkbox";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@skateshop/ui/components/field";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@skateshop/ui/components/number-input";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { Textarea } from "@skateshop/ui/components/textarea";
import { cn } from "@skateshop/ui/lib/utils";
import { useActionState, useId, useState } from "react";

import { VariantName } from "@/components/variant-name";
import { formatPrice } from "@/lib/format";
import { maxRefundReasonLength } from "@/lib/refunds";

import { refundOrderAction, type RefundState } from "../refund-actions";

interface RefundableItem {
  id: string;
  productName: string;
  variantName: string;
  unitPrice: number;
  remaining: number;
}

interface OrderActionsProps {
  slug: string;
  orderId: string;
  orderNumber: string;
  currency: string;
  refundableAmount: number;
  totals: {
    subtotal: number;
    discountTotal: number;
    giftCardTotal: number;
    isTaxedBeforeGiftCard: boolean;
    shippingTotal: number;
    taxTotal: number;
    total: number;
  };
  hasShipping: boolean;
  items: RefundableItem[];
  isShipped: boolean;
  canCancel: boolean;
}

function useRefundAction(
  slug: string,
  orderId: string,
  onRefunded: () => void,
) {
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [state, formAction, isPending] = useActionState(
    async (previous: RefundState, formData: FormData) => {
      let next: RefundState;
      try {
        next = await refundOrderAction(slug, orderId, previous, formData);
      } catch {
        return {
          error:
            "Couldn't reach skateshop. Check your connection and try again: the same refund won't be made twice.",
          canRetry: true,
        };
      }
      if (!next.canRetry) setRequestId(crypto.randomUUID());
      if (next.refundedAt) onRefunded();
      return next;
    },
    {} satisfies RefundState,
  );
  return { requestId, state, formAction, isPending };
}

function ReasonField({
  id,
  isDisabled,
  isCharged = true,
}: {
  id: string;
  isDisabled: boolean;
  isCharged?: boolean;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>
        Reason{" "}
        <span className="font-normal text-muted-foreground">(optional)</span>
      </FieldLabel>
      <Textarea
        id={id}
        name="reason"
        maxLength={maxRefundReasonLength}
        disabled={isDisabled}
        placeholder="Sent the wrong size"
        className="max-h-32"
        aria-describedby={`${id}-hint`}
      />
      <FieldDescription id={`${id}-hint`}>
        {isCharged
          ? "Only you see this. It's saved with the refund in Stripe."
          : "Only you see this. It's saved on the order."}
      </FieldDescription>
    </Field>
  );
}

export function OrderActions(props: OrderActionsProps) {
  return (
    <>
      {props.canCancel ? <CancelOrderDialog {...props} /> : null}
      {props.refundableAmount > 0 ? <RefundOrderDialog {...props} /> : null}
    </>
  );
}

function RefundOrderDialog({
  slug,
  orderId,
  orderNumber,
  currency,
  refundableAmount,
  totals,
  hasShipping,
  items,
  isShipped,
}: OrderActionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<"full" | "items">("full");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const id = useId();
  const { requestId, state, formAction, isPending } = useRefundAction(
    slug,
    orderId,
    () => setIsOpen(false),
  );

  const itemsAmount = Math.min(
    refundableAmount,
    getItemsRefundAmount(
      items.reduce(
        (sum, item) => sum + item.unitPrice * (quantities[item.id] ?? 0),
        0,
      ),
      totals,
    ),
  );
  const amount = mode === "full" ? refundableAmount : itemsAmount;
  const hasItems = items.some((item) => item.remaining > 0);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (isPending) return;
        setIsOpen(open);
        if (open) {
          setMode("full");
          setQuantities({});
        }
      }}
      dismissible={!isPending}
    >
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        Refund
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent
        initialFocus="content"
        className="fixed inset-0 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col rounded-xl bg-popover text-foreground shadow-edge-popover"
      >
        <form
          action={formAction}
          onSubmit={(event) => {
            if (isPending || amount <= 0) event.preventDefault();
          }}
          className="flex min-h-0 flex-col"
        >
          <input type="hidden" name="requestId" value={requestId} />
          <input type="hidden" name="expectedAmount" value={amount} />
          <div className="flex flex-col gap-1.5 px-6 pt-6">
            <DialogTitle className="text-base leading-6 font-medium">
              Refund order {orderNumber}
            </DialogTitle>
            <DialogDescription className="text-sm leading-5 text-muted-foreground">
              Stripe returns the money to the buyer's card in 5 to 10 days, and
              they get an email about it.
            </DialogDescription>
          </div>

          <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-6 py-5">
            <RadioGroup
              name="mode"
              aria-label="What to refund"
              value={mode}
              onValueChange={(value) => setMode(value as "full" | "items")}
              disabled={isPending}
            >
              <label className="flex items-baseline gap-2.5 text-sm leading-5">
                <RadioGroupItem value="full" className="translate-y-0.5" />
                <span>
                  Everything left{" "}
                  <span className="text-muted-foreground">
                    · {formatPrice(refundableAmount, currency, "en")}
                    {hasShipping ? ", shipping included" : ""}
                  </span>
                </span>
              </label>
              <label
                className={cn(
                  "flex items-baseline gap-2.5 text-sm leading-5",
                  !hasItems && "text-muted-foreground",
                )}
              >
                <RadioGroupItem
                  value="items"
                  disabled={!hasItems}
                  className="translate-y-0.5"
                />
                Some items
              </label>
            </RadioGroup>

            {mode === "items" ? (
              <ul className="flex flex-col">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 border-t border-border py-2.5 last:border-b"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm leading-4.5 wrap-anywhere">
                        <bdi>{item.productName}</bdi>
                        {item.variantName ? (
                          <>
                            {" "}
                            · <VariantName name={item.variantName} />
                          </>
                        ) : null}
                      </span>
                      <span className="font-mono text-xs leading-4 text-muted-foreground tabular-nums">
                        {formatPrice(item.unitPrice, currency, "en")} ·{" "}
                        {item.remaining === 0
                          ? "all refunded"
                          : `${item.remaining} left`}
                      </span>
                    </div>
                    <NumberInput
                      name={`quantity:${item.id}`}
                      min={0}
                      max={item.remaining}
                      value={quantities[item.id] ?? 0}
                      disabled={isPending || item.remaining === 0}
                      onValueChange={(value) =>
                        setQuantities((current) => ({
                          ...current,
                          [item.id]: value ?? 0,
                        }))
                      }
                    >
                      <NumberInputGroup>
                        <NumberInputDecrement aria-label="Decrease" />
                        <NumberInputControl
                          aria-label={`Quantity to refund, ${item.productName}${item.variantName ? ` · ${item.variantName}` : ""}`}
                        />
                        <NumberInputIncrement aria-label="Increase" />
                      </NumberInputGroup>
                    </NumberInput>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex items-start gap-2.5">
              <Checkbox
                id={`${id}-restock`}
                name="restock"
                defaultChecked={!isShipped}
                disabled={isPending}
                aria-describedby={`${id}-restock-hint`}
                className="mt-0.5"
              />
              <div className="flex flex-col gap-0.5">
                <label htmlFor={`${id}-restock`} className="text-sm leading-5">
                  Put the items back in stock
                </label>
                <p
                  id={`${id}-restock-hint`}
                  className="text-[0.8125rem] leading-4.5 text-muted-foreground"
                >
                  {isShipped
                    ? "Leave this off unless the items came back to you."
                    : "The order hasn't shipped, so the items are still with you."}
                </p>
              </div>
            </div>

            <ReasonField id={`${id}-reason`} isDisabled={isPending} />

            {state.error ? (
              <p role="alert" className="text-sm text-destructive">
                {state.error}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-6 py-4">
            <DialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                />
              }
            >
              Cancel
            </DialogClose>
            <Button
              type="submit"
              size="sm"
              aria-disabled={isPending || amount <= 0 || undefined}
              className="aria-disabled:opacity-60"
            >
              {isPending
                ? "Refunding…"
                : amount > 0
                  ? `Refund ${formatPrice(amount, currency, "en")}`
                  : "Refund"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CancelOrderDialog({
  slug,
  orderId,
  orderNumber,
  currency,
  refundableAmount,
  totals,
}: OrderActionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const { requestId, state, formAction, isPending } = useRefundAction(
    slug,
    orderId,
    () => setIsOpen(false),
  );

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!isPending) setIsOpen(open);
      }}
      dismissible={!isPending}
    >
      <AlertDialogTrigger render={<Button size="sm" variant="outline" />}>
        Cancel order
      </AlertDialogTrigger>
      <AlertDialogBackdrop />
      <AlertDialogContent>
        <form
          action={formAction}
          onSubmit={(event) => {
            if (isPending) event.preventDefault();
          }}
          className="flex flex-col gap-5"
        >
          <input type="hidden" name="requestId" value={requestId} />
          <input type="hidden" name="mode" value="cancel" />
          <input type="hidden" name="expectedAmount" value={refundableAmount} />
          <div className="flex flex-col gap-1.5">
            <AlertDialogTitle>Cancel order {orderNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              {refundableAmount > 0 ? (
                <>
                  The buyer gets {formatPrice(refundableAmount, currency, "en")}{" "}
                  back and an email about it
                </>
              ) : (
                "Nothing was charged, so the buyer gets no refund email"
              )}
              {totals.giftCardTotal > 0
                ? `, ${formatPrice(totals.giftCardTotal, currency, "en")} goes back on their gift card`
                : ""}
              , and the items go back in stock. This can't be undone.
            </AlertDialogDescription>
          </div>
          <ReasonField
            id={`${id}-reason`}
            isDisabled={isPending}
            isCharged={refundableAmount > 0}
          />
          {state.error ? (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AlertDialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                />
              }
            >
              Keep order
            </AlertDialogClose>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              aria-disabled={isPending || undefined}
              className="aria-disabled:opacity-60"
            >
              {isPending
                ? "Canceling…"
                : refundableAmount > 0
                  ? "Cancel and refund"
                  : "Cancel order"}
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
