"use client";

import {
  Carousel,
  CarouselContent,
  CarouselIndicator,
  CarouselIndicatorGroup,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport,
} from "@skateshop/ui/components/carousel";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { cn } from "@skateshop/ui/lib/utils";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ImageIcon,
  XIcon,
} from "lucide-react";
import Image from "next/image";
import * as React from "react";

interface ProductGalleryImage {
  id: string;
  url: string;
  alt: string | null;
}

interface ProductGalleryProps {
  productName: string;
  productLanguage: { lang?: string; dir?: string };
  images: ProductGalleryImage[];
  labels: Record<
    "gallery" | "enlarge" | "close" | "previous" | "next" | "choose",
    string
  >;
  photoNumberTemplate: string;
}

const ringClassName =
  "focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none";

const stepClassName = cn(
  "absolute top-1/2 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-(--s-background)/85 text-(--s-foreground) shadow-(--s-tile-shadow) backdrop-blur-sm transition-opacity hover:bg-(--s-background) data-disabled:cursor-default data-disabled:opacity-40",
  ringClassName,
  "focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-background)",
);

export function ProductGallery({
  productName,
  productLanguage,
  images,
  labels,
  photoNumberTemplate,
}: ProductGalleryProps) {
  const id = React.useId();
  const [page, setPage] = React.useState(1);
  const triggerRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const lightboxViewportRef = React.useRef<HTMLDivElement>(null);
  const thumbnailsRef = React.useRef<HTMLDivElement>(null);
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const hasMany = images.length > 1;

  function onPageChange(nextPage: number) {
    setPage(nextPage);
    const strip = thumbnailsRef.current;
    const thumbnail = strip?.children[nextPage - 1];
    if (!strip || !(thumbnail instanceof HTMLElement)) return;
    strip.scrollTo({
      top:
        thumbnail.offsetTop - (strip.clientHeight - thumbnail.offsetHeight) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  function onPageSettle(settledPage: number) {
    const viewport = viewportRef.current;
    const focused = document.activeElement;
    if (!viewport || focused === viewport || !viewport.contains(focused)) {
      return;
    }
    triggerRefs.current[settledPage - 1]?.focus({ preventScroll: true });
  }

  function getPhotoNumber(index: number) {
    return photoNumberTemplate
      .replace("{index}", String(index + 1))
      .replace("{total}", String(images.length));
  }

  if (images.length === 0) {
    return (
      <section
        aria-label={labels.gallery}
        className="px-4 pt-3 lg:px-0 lg:pt-0"
      >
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
    <Dialog>
      <Carousel
        aria-label={labels.gallery}
        page={page}
        onPageChange={onPageChange}
        onPageChangeComplete={onPageSettle}
        className={cn(
          "flex w-full flex-col gap-2.5 px-4 pt-3 lg:px-0 lg:pt-0",
          hasMany && "lg:grid lg:grid-cols-[4.5rem_minmax(0,1fr)] lg:gap-3",
        )}
      >
        <div className="relative lg:col-start-2 lg:row-start-1">
          <CarouselViewport
            ref={viewportRef}
            className={cn(
              "scrollbar-none rounded-(--s-radius-tile) shadow-(--s-tile-shadow-phone) lg:shadow-(--s-tile-shadow) [&::-webkit-scrollbar]:hidden",
              ringClassName,
            )}
          >
            <CarouselContent>
              {images.map((image, index) => (
                <CarouselItem
                  key={image.id}
                  aria-label={getPhotoNumber(index)}
                  className="basis-full"
                >
                  <DialogTrigger
                    id={`${id}-photo-${index}`}
                    ref={(element) => {
                      triggerRefs.current[index] = element;
                    }}
                    className="relative block h-100 w-full cursor-zoom-in overflow-hidden bg-(--s-tile) after:pointer-events-none after:absolute after:inset-0 after:outline-transparent focus-visible:outline-none focus-visible:after:shadow-[inset_0_0_0_2px_var(--s-ring)] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 lg:aspect-19/20 lg:h-auto"
                  >
                    <Image
                      src={image.url}
                      {...(image.alt ? {} : productLanguage)}
                      alt={image.alt ?? (index === 0 ? productName : "")}
                      fill
                      preload={index === 0}
                      sizes="(min-width: 1024px) 56vw, 100vw"
                      className="object-cover"
                    />
                    <span className="sr-only">{labels.enlarge}</span>
                  </DialogTrigger>
                </CarouselItem>
              ))}
            </CarouselContent>
          </CarouselViewport>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-(--s-radius-tile) shadow-(--s-tile-ring-overlay)"
          />
          {hasMany ? (
            <>
              <CarouselPrevious
                aria-label={labels.previous}
                className={cn(stepClassName, "inset-s-4 hidden lg:inline-flex")}
              >
                <ChevronLeftIcon
                  aria-hidden="true"
                  className="size-5 rtl:rotate-180"
                />
              </CarouselPrevious>
              <CarouselNext
                aria-label={labels.next}
                className={cn(stepClassName, "inset-e-4 hidden lg:inline-flex")}
              >
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-5 rtl:rotate-180"
                />
              </CarouselNext>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-e-3 bottom-3 rounded-(--s-radius-button) bg-(--s-background)/85 px-2 py-0.5 text-xs/5 font-medium text-(--s-foreground) tabular-nums backdrop-blur-sm lg:hidden"
              >
                <bdi dir="ltr">{`${page} / ${images.length}`}</bdi>
              </span>
            </>
          ) : null}
        </div>

        {hasMany ? (
          <>
            <CarouselIndicatorGroup
              aria-label={labels.choose}
              ref={thumbnailsRef}
              className="relative flex scrollbar-none items-center justify-center gap-1 lg:col-start-1 lg:row-start-1 lg:h-0 lg:min-h-full lg:flex-col lg:items-stretch lg:justify-start lg:gap-2 lg:overflow-y-auto lg:p-0.5 [&::-webkit-scrollbar]:hidden"
            >
              {images.map((image, index) => (
                <CarouselIndicator
                  key={image.id}
                  page={index + 1}
                  aria-label={getPhotoNumber(index)}
                  className={cn(
                    "group relative inline-flex size-5 shrink-0 items-center justify-center rounded-full lg:aspect-square lg:size-auto lg:w-full lg:overflow-hidden lg:rounded-(--s-radius-badge) lg:bg-(--s-tile) lg:opacity-60 lg:transition-opacity lg:after:pointer-events-none lg:after:absolute lg:after:inset-0 lg:after:rounded-[inherit] lg:after:shadow-(--s-tile-ring-overlay) lg:hover:opacity-100 lg:data-selected:opacity-100 lg:data-selected:after:shadow-[inset_0_0_0_2px_var(--s-foreground)]",
                    ringClassName,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-(--s-line) transition-colors group-data-selected:bg-(--s-foreground) lg:hidden"
                  />
                  <Image
                    src={image.url}
                    alt=""
                    fill
                    sizes="72px"
                    className="hidden object-cover lg:block"
                  />
                </CarouselIndicator>
              ))}
            </CarouselIndicatorGroup>
          </>
        ) : null}
      </Carousel>

      <DialogBackdrop className="bg-black/30 dark:bg-black/60" />
      <DialogContent
        initialFocus={() => lightboxViewportRef.current}
        finalFocus={() => triggerRefs.current[page - 1] ?? null}
        className="s-ui fixed inset-0 flex size-full max-h-none max-w-none flex-col bg-(--s-background) text-(--s-foreground)"
      >
        <DialogTitle {...productLanguage} className="sr-only">
          {productName}
        </DialogTitle>
        <Carousel
          aria-label={labels.gallery}
          page={page}
          onPageChange={onPageChange}
          className="relative flex min-h-0 flex-1 flex-col"
        >
          <div className="flex items-center justify-between gap-4 px-4 py-3 lg:px-6">
            <span
              aria-hidden="true"
              dir="ltr"
              className="text-sm/5 text-(--s-soft) tabular-nums"
            >
              {hasMany ? `${page} / ${images.length}` : null}
            </span>
            <DialogClose
              aria-label={labels.close}
              className={cn(
                "inline-flex size-10 items-center justify-center rounded-full text-(--s-foreground) hover:bg-(--s-tile)",
                ringClassName,
              )}
            >
              <XIcon aria-hidden="true" className="size-5" />
            </DialogClose>
          </div>
          <div className="relative min-h-0 flex-1">
            <CarouselViewport
              ref={lightboxViewportRef}
              className="size-full scrollbar-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--s-ring) [&::-webkit-scrollbar]:hidden"
            >
              <CarouselContent className="h-full">
                {images.map((image, index) => (
                  <CarouselItem
                    key={image.id}
                    aria-label={getPhotoNumber(index)}
                    className="relative h-full basis-full"
                  >
                    <Image
                      src={image.url}
                      {...(image.alt ? {} : productLanguage)}
                      alt={image.alt ?? (index === 0 ? productName : "")}
                      fill
                      sizes="100vw"
                      className="object-contain"
                    />
                  </CarouselItem>
                ))}
              </CarouselContent>
            </CarouselViewport>
            {hasMany ? (
              <>
                <CarouselPrevious
                  aria-label={labels.previous}
                  className={cn(stepClassName, "inset-s-4")}
                >
                  <ChevronLeftIcon
                    aria-hidden="true"
                    className="size-5 rtl:rotate-180"
                  />
                </CarouselPrevious>
                <CarouselNext
                  aria-label={labels.next}
                  className={cn(stepClassName, "inset-e-4")}
                >
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-5 rtl:rotate-180"
                  />
                </CarouselNext>
              </>
            ) : null}
          </div>
        </Carousel>
      </DialogContent>
    </Dialog>
  );
}
