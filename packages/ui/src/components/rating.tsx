"use client";

import {
  RatingItem as RatingItemPrimitive,
  Rating as RatingPrimitive,
} from "@ui-sdk/react/rating";
import { cn } from "cn";
import { StarIcon } from "lucide-react";
import * as React from "react";

function Rating({
  className,
  children,
  ...props
}: React.ComponentProps<typeof RatingPrimitive>) {
  return (
    <RatingPrimitive
      className={cn(
        "inline-flex items-center gap-0.5 outline-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children ?? <RatingItem />}
    </RatingPrimitive>
  );
}

function RatingItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof RatingItemPrimitive>) {
  return (
    <RatingItemPrimitive
      className={cn(
        "relative inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground/40 outline-transparent transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:outline-2 data-filled:text-foreground data-highlighted:text-foreground data-readonly:cursor-default data-checked:text-foreground data-disabled:cursor-not-allowed [&_svg]:size-6 [&_svg]:fill-current",
        className,
      )}
      {...props}
    >
      {children ?? <StarIcon aria-hidden="true" strokeWidth={1.5} />}
    </RatingItemPrimitive>
  );
}

export { Rating, RatingItem };
