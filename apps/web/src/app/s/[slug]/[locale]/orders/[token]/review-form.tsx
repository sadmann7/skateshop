"use client";

import { Button } from "@skateshop/ui/components/button";
import { Rating, RatingItem } from "@skateshop/ui/components/rating";
import { cn } from "@skateshop/ui/lib/utils";
import { StarIcon } from "lucide-react";
import * as React from "react";

import { withNetworkFallback } from "@/lib/store-action";

import {
  postReview,
  type ReviewFormError,
  type ReviewFormState,
} from "./actions";

const maxBodyLength = 2000;
const maxAuthorNameLength = 60;

export interface ReviewFormLabels {
  rating: string;
  ratingOptions: string[];
  name: string;
  body: string;
  optional: string;
  submit: string;
  submitting: string;
  posted: string;
}

interface ReviewFormProps {
  slug: string;
  locale: string;
  token: string;
  productId: string;
  productName: string;
  defaultAuthorName: string;
  labels: ReviewFormLabels;
  errors: Record<ReviewFormError, string>;
}

const fieldClassName =
  "w-full min-w-0 rounded-(--s-radius-button) border-0 bg-(--s-background) px-3 text-base/6 text-(--s-foreground) transition-shadow outline-none placeholder:text-(--s-soft) focus-visible:ring-2 focus-visible:ring-(--s-ring) lg:text-[15px]/6";

function lineClassName(isInvalid: boolean) {
  return isInvalid
    ? "shadow-[inset_0_0_0_1px_var(--s-error)]"
    : "shadow-[inset_0_0_0_1px_var(--s-control-line)] focus-visible:shadow-[inset_0_0_0_1px_var(--s-foreground)]";
}

export function ReviewForm({
  slug,
  locale,
  token,
  productId,
  productName,
  defaultAuthorName,
  labels,
  errors,
}: ReviewFormProps) {
  const id = React.useId();
  const [rating, setRating] = React.useState<number | null>(null);
  const [authorName, setAuthorName] = React.useState(defaultAuthorName);
  const [body, setBody] = React.useState("");
  const [state, formAction, isPending] = React.useActionState(
    (previous: ReviewFormState, formData: FormData) =>
      withNetworkFallback(() => postReview(previous, formData), {
        error: "network" as const,
        at: Date.now(),
      }),
    null,
  );
  const [settledState, setSettledState] = React.useState<ReviewFormState>(null);
  const error =
    !isPending && state && "error" in state && state !== settledState
      ? state.error
      : null;
  const fieldErrors = ["rating", "authorName", "body"] as const;
  const formError =
    error && !(fieldErrors as readonly string[]).includes(error) ? error : null;
  function settleError(field: ReviewFormError) {
    if (error === field || formError) setSettledState(state);
  }
  const errorMessage = (field: ReviewFormError) =>
    error === field ? (
      <p
        id={`${id}-error`}
        role="alert"
        className="text-[13px]/4.5 text-(--s-error)"
      >
        {errors[field]}
      </p>
    ) : null;

  if (state && "status" in state) {
    return (
      <p role="status" className="text-sm/5 text-(--s-body)">
        {labels.posted}
      </p>
    );
  }

  return (
    <form action={formAction} noValidate className="flex flex-col gap-3.5">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="productId" value={productId} />

      <div className="flex flex-col gap-1">
        <span
          id={`${id}-rating`}
          className="text-[13px]/5 font-medium text-(--s-foreground) lg:text-sm/5"
        >
          {labels.rating}
        </span>
        <Rating
          name="rating"
          value={rating}
          onValueChange={(value) => {
            setRating(value);
            settleError("rating");
          }}
          aria-labelledby={`${id}-rating`}
          aria-describedby={error === "rating" ? `${id}-error` : undefined}
          getValueLabel={(value) =>
            labels.ratingOptions[value - 1] ?? String(value)
          }
          className="-ms-1.5"
        >
          <RatingItem className="size-9 rounded-(--s-radius-badge) text-(--s-soft) has-focus-visible:ring-(--s-ring) data-filled:text-(--s-foreground) data-highlighted:text-(--s-foreground) data-checked:text-(--s-foreground) [&_svg]:fill-transparent data-filled:[&_svg]:fill-current data-highlighted:[&_svg]:fill-current data-checked:[&_svg]:fill-current">
            <StarIcon aria-hidden="true" strokeWidth={1.5} />
          </RatingItem>
        </Rating>
        {errorMessage("rating")}
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${id}-name`}
          className="text-[13px]/5 font-medium text-(--s-foreground) lg:text-sm/5"
        >
          {labels.name}
        </label>
        <input
          id={`${id}-name`}
          name="authorName"
          type="text"
          autoComplete="given-name"
          maxLength={maxAuthorNameLength}
          value={authorName}
          onChange={(event) => {
            setAuthorName(event.target.value);
            settleError("authorName");
          }}
          aria-invalid={error === "authorName" ? true : undefined}
          aria-describedby={error === "authorName" ? `${id}-error` : undefined}
          className={cn(
            fieldClassName,
            "h-11 lg:h-10",
            lineClassName(error === "authorName"),
          )}
        />
        {errorMessage("authorName")}
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${id}-body`}
          className="flex items-baseline justify-between gap-3 text-[13px]/5 font-medium text-(--s-foreground) lg:text-sm/5"
        >
          {labels.body}
          <span className="font-normal text-(--s-soft)">{labels.optional}</span>
        </label>
        <textarea
          id={`${id}-body`}
          name="body"
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            settleError("body");
          }}
          rows={4}
          maxLength={maxBodyLength}
          aria-invalid={error === "body" ? true : undefined}
          aria-describedby={error === "body" ? `${id}-error` : undefined}
          className={cn(
            fieldClassName,
            "min-h-24 resize-y py-2.5",
            lineClassName(error === "body"),
          )}
        />
        {errorMessage("body")}
      </div>

      {formError ? (
        <p role="alert" className="text-[13px]/4.5 text-(--s-error)">
          {errors[formError]}
        </p>
      ) : null}

      <Button
        type="submit"
        disabled={isPending}
        focusableWhenDisabled
        className="h-11 self-start rounded-(--s-radius-button) border-0 bg-(--s-action) px-5 text-[15px]/5 font-medium text-(--s-action-foreground) transition-colors hover:bg-(--s-action-hover) focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid aria-disabled:opacity-50 lg:h-10 forced-colors:border"
      >
        {isPending ? labels.submitting : labels.submit}
        <span className="sr-only"> · {productName}</span>
      </Button>
    </form>
  );
}
