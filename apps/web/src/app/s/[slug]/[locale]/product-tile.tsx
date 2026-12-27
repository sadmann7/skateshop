import type { ComponentProps, ReactNode } from "react";

import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { getNameDirection } from "@/lib/locales";

interface ProductTileProps {
  href?: string;
  name: string;
  nameProps?: ComponentProps<"span">;
  image: { url: string } | null;
  imageSizes: string;
  isImageEager?: boolean;
  isPrefetched?: boolean;
  badge?: ReactNode;
  price: ReactNode;
  rating?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function ProductTile({
  href,
  name,
  nameProps,
  image,
  imageSizes,
  isImageEager = false,
  isPrefetched = true,
  badge,
  price,
  rating,
  action,
  className,
}: ProductTileProps) {
  const contentClassName =
    "flex h-full flex-col gap-2.5 rounded-(--s-radius-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-4 focus-visible:ring-offset-(--s-background) focus-visible:outline-none md:gap-3";
  const content = (
    <>
      <div className="relative flex aspect-4/5 max-h-(--s-tile-max-height,none) items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) shadow-(--s-tile-shadow-phone) transition-[box-shadow,background-color] duration-150 group-hover:bg-(--s-tile-hover) group-hover:shadow-(--s-tile-shadow-hover) md:shadow-(--s-tile-shadow)">
        {image ? (
          <Image
            src={image.url}
            alt=""
            fill
            sizes={imageSizes}
            loading={isImageEager ? "eager" : undefined}
            className="object-cover"
          />
        ) : (
          <ImageIcon aria-hidden="true" className="size-8 text-(--s-soft)/35" />
        )}
        {badge}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay) transition-shadow duration-150 group-hover:shadow-(--s-tile-ring-overlay-hover)"
        />
      </div>

      <div className="flex flex-col gap-0.5 text-sm/5 md:flex-row md:items-baseline md:justify-between md:gap-3 md:text-base/6">
        <span
          {...nameProps}
          dir={getNameDirection(name)}
          className="max-w-full min-w-0 self-start truncate text-(--s-foreground) transition-colors duration-150 md:self-auto md:text-(--s-body) md:group-hover:text-(--s-foreground)"
        >
          {name}
        </span>
        {price}
      </div>
      {rating}
    </>
  );

  return (
    <li className={cn("group relative", className)}>
      {href ? (
        <Link href={href} prefetch={isPrefetched} className={contentClassName}>
          {content}
        </Link>
      ) : (
        <div className={contentClassName}>{content}</div>
      )}
      {action}
    </li>
  );
}

export function ProductTileAction({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-4/5 max-h-(--s-tile-max-height,none) w-full flex-col items-end justify-end p-2 md:p-3">
      <div className="pointer-events-auto max-w-full">{children}</div>
    </div>
  );
}

export function ProductTilePrice({
  formattedPrice,
  fromLabel,
}: {
  formattedPrice: string;
  fromLabel?: string;
}) {
  return (
    <span className="inline-flex shrink-0 flex-wrap items-baseline gap-1 text-(--s-soft) tabular-nums">
      {fromLabel ? <span>{fromLabel}</span> : null}
      <bdi dir="ltr">{formattedPrice}</bdi>
    </span>
  );
}

export function ProductTileBadge({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "absolute inset-s-2.5 top-2.5 z-10 inline-flex h-5.5 items-center rounded-(--s-radius-button) px-2 text-xs/5.5 font-medium md:inset-s-3 md:top-3",
        className,
      )}
      {...props}
    />
  );
}
