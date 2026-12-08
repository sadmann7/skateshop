"use client";

import { cn } from "@skateshop/ui/lib/utils";
import Image from "next/image";
import { useState } from "react";

const sizeClasses = {
  sm: { box: "size-7 text-xs", px: 28 },
  md: { box: "size-8 text-xs", px: 32 },
  lg: { box: "size-14 text-base", px: 56 },
} as const;

interface AccountAvatarProps {
  initials: string;
  imageUrl?: string | null;
  size?: keyof typeof sizeClasses;
  className?: string;
}

export function AccountAvatar({
  initials,
  imageUrl,
  size = "sm",
  className,
}: AccountAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(imageUrl && imageUrl !== failedUrl);
  const { box, px } = sizeClasses[size];

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent font-medium text-foreground ring-1 ring-border/70 ring-inset",
        box,
        className,
      )}
    >
      {showImage && imageUrl ? (
        <Image
          src={imageUrl}
          alt=""
          width={px}
          height={px}
          unoptimized
          onError={() => setFailedUrl(imageUrl)}
          className="size-full object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
}
