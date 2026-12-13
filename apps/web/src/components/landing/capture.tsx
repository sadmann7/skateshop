import { cn } from "@skateshop/ui/lib/utils";
import Image, { type StaticImageData } from "next/image";

interface CaptureProps {
  light: StaticImageData;
  dark: StaticImageData;
  alt: string;
  sizes: string;
  isEager?: boolean;
  className?: string;
}

export function Capture({
  light,
  dark,
  alt,
  sizes,
  isEager = false,
  className,
}: CaptureProps) {
  return (
    <>
      <Image
        src={light}
        alt={alt}
        sizes={sizes}
        loading={isEager ? "eager" : "lazy"}
        className={cn("dark:hidden", className)}
      />
      <Image
        src={dark}
        alt={alt}
        sizes={sizes}
        loading={isEager ? "eager" : "lazy"}
        className={cn("hidden dark:block", className)}
      />
    </>
  );
}
