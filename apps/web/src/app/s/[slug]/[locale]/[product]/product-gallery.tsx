"use client";

import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import * as React from "react";

interface ProductGalleryImage {
  id: string;
  url: string;
  alt: string | null;
}

interface ProductGalleryProps {
  productName: string;
  images: ProductGalleryImage[];
  galleryLabel: string;
  photoNumberTemplate: string;
}

export function ProductGallery({
  productName,
  images,
  galleryLabel,
  photoNumberTemplate,
}: ProductGalleryProps) {
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const slideRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [activeIndex, setActiveIndex] = React.useState(0);

  React.useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || images.length <= 1) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          if (!Number.isNaN(index)) setActiveIndex(index);
        }
      },
      { root: scroller, threshold: 0.6 },
    );

    for (const slide of slideRefs.current) {
      if (slide) observer.observe(slide);
    }

    return () => observer.disconnect();
  }, [images.length]);

  function onSelectSlide(index: number) {
    setActiveIndex(index);
    slideRefs.current[index]?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }

  if (images.length === 0) {
    return (
      <section aria-label={galleryLabel} className="px-4 pt-3 lg:px-0 lg:pt-0">
        <div className="relative flex h-100 items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) shadow-(--s-tile-shadow-phone) lg:aspect-19/20 lg:h-auto lg:shadow-(--s-tile-shadow)">
          <ImageIcon
            aria-hidden="true"
            className="size-12 text-(--s-soft)/35"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay)"
          />
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={galleryLabel}
      className="flex w-full flex-col gap-2.5 px-4 pt-3 lg:gap-4 lg:px-0 lg:pt-0"
    >
      <div
        ref={scrollerRef}
        className="flex snap-x snap-mandatory scrollbar-none gap-3 overflow-x-auto lg:flex-col lg:gap-4 lg:overflow-visible [&::-webkit-scrollbar]:hidden"
      >
        {images.map((image, index) => (
          <div
            key={image.id}
            data-index={index}
            ref={(element) => {
              slideRefs.current[index] = element;
            }}
            className="relative h-100 w-full shrink-0 snap-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) shadow-(--s-tile-shadow-phone) lg:aspect-19/20 lg:h-auto lg:snap-none lg:shadow-(--s-tile-shadow)"
          >
            <Image
              src={image.url}
              alt={image.alt ?? (index === 0 ? productName : "")}
              fill
              preload={index === 0}
              sizes="(min-width: 1024px) 56vw, 100vw"
              className="object-cover"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay)"
            />
          </div>
        ))}
      </div>

      {images.length > 1 ? (
        <div className="flex items-center justify-center gap-0.5 lg:hidden">
          {images.map((image, index) => {
            const isActive = index === activeIndex;
            const label = photoNumberTemplate
              .replace("{index}", String(index + 1))
              .replace("{total}", String(images.length));

            return (
              <button
                key={image.id}
                type="button"
                aria-label={label}
                aria-current={isActive ? "true" : undefined}
                onClick={() => onSelectSlide(index)}
                className="inline-flex size-5 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 rounded-full transition-colors",
                    isActive ? "bg-(--s-foreground)" : "bg-(--s-line)",
                  )}
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
