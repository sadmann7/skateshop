"use client";

import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import {
  RadioGroup,
  RadioGroupItem,
} from "@skateshop/ui/components/radio-group";
import { cn } from "@skateshop/ui/lib/utils";
import { CameraIcon, CheckIcon, LockIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { maxLandingNameLength } from "@/lib/landing-choices";
import { storeAccentPresets } from "@/lib/store-branding";

import { CreateStoreButton, useCreateStoreHref } from "./create-store-button";
import { getStripeFee, goodsPresets, ownPriceDefault } from "./goods";
import { landingHeadlineLines } from "./landing-links";
import { formatLandingPrice, useLandingStore } from "./landing-store";
import { StorePreview } from "./store-preview";

const ringClassName =
  "outline-offset-2 outline-(--store-accent-foreground) focus-visible:outline-2 focus-visible:outline-solid has-focus-visible:outline-2 has-focus-visible:outline-solid forced-colors:outline-[Highlight]";

const chipClassName = cn(
  "relative inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-current px-4 text-[15px] font-medium transition-colors",
  ringClassName,
);

const inputClassName =
  "h-12 border-current bg-transparent px-4 text-lg font-medium text-(--store-accent-foreground) shadow-none placeholder:font-normal placeholder:text-(--landing-placeholder) selection:bg-(--store-accent-foreground) selection:text-(--store-accent) autofill:shadow-[inset_0_0_0_3rem_var(--store-accent)] autofill:[-webkit-text-fill-color:var(--store-accent-foreground)] focus-visible:border-current focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--store-accent-foreground) focus-visible:outline-solid md:text-lg dark:bg-transparent";

const legendClassName =
  "mb-2 text-base leading-5 font-medium xl:float-start xl:mb-0 xl:w-40 xl:leading-11";

function GoodsField() {
  const { goods, own, chooseGoods, choosePhoto, updateOwn } = useLandingStore();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [isPhotoUnreadable, setIsPhotoUnreadable] = React.useState(false);
  const [hasRemovedPhoto, setHasRemovedPhoto] = React.useState(false);

  async function changePhoto(file: File) {
    setIsPhotoUnreadable(!(await choosePhoto(file)));
  }

  return (
    <FieldSet className="gap-0 xl:block">
      <FieldLegend className={legendClassName}>What do you sell?</FieldLegend>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        aria-label="Photo of something you sell"
        tabIndex={-1}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void changePhoto(file);
          event.target.value = "";
        }}
      />
      {own ? (
        <div className="flex gap-2 xl:ms-40">
          <Input
            autoFocus
            aria-label="Product name"
            placeholder="Product name"
            maxLength={40}
            value={own.name}
            onChange={(event) => updateOwn({ name: event.target.value })}
            className={cn(
              inputClassName,
              "h-11 min-w-0 flex-1 text-base md:text-base",
            )}
          />
          <span className="relative w-24 shrink-0">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 inset-s-4 flex items-center text-(--landing-placeholder)"
            >
              $
            </span>
            <Input
              aria-label="Price in dollars"
              inputMode="decimal"
              placeholder={String(ownPriceDefault / 100)}
              maxLength={7}
              value={own.priceText}
              onChange={(event) => updateOwn({ priceText: event.target.value })}
              className={cn(
                inputClassName,
                "h-11 ps-8 pe-2 text-base md:text-base",
              )}
            />
          </span>
          <button
            type="button"
            aria-label="Remove your photo"
            onClick={() => {
              setHasRemovedPhoto(true);
              chooseGoods(goodsPresets[0].id);
            }}
            className={cn(chipClassName, "w-11 shrink-0 justify-center px-0")}
          >
            <XIcon aria-hidden="true" className="size-4.5" />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-x-1.5 gap-y-2 xl:ms-40">
          <RadioGroup
            aria-label="Example products"
            value={goods.id}
            onValueChange={(value) => {
              if (typeof value !== "string") return;
              setIsPhotoUnreadable(false);
              chooseGoods(value);
            }}
            className="flex w-auto flex-wrap gap-x-1.5 gap-y-2"
          >
            {goodsPresets.map((preset) => (
              <label
                key={preset.id}
                className={cn(
                  chipClassName,
                  "has-data-checked:border-(--store-accent-foreground) has-data-checked:bg-(--store-accent-foreground) has-data-checked:text-(--store-accent) forced-colors:has-data-checked:border-[Highlight] forced-colors:has-data-checked:bg-[Highlight] forced-colors:has-data-checked:text-[HighlightText] forced-colors:has-data-checked:forced-color-adjust-none",
                )}
              >
                <RadioGroupItem
                  value={preset.id}
                  aria-label={preset.label}
                  className="absolute inset-0 aspect-auto size-full opacity-0"
                />
                {preset.label}
              </label>
            ))}
          </RadioGroup>
          <button
            type="button"
            autoFocus={hasRemovedPhoto}
            onClick={() => fileRef.current?.click()}
            className={cn(chipClassName, "border-dashed ps-3")}
          >
            <CameraIcon aria-hidden="true" className="size-4.5" />
            Use my photo
          </button>
        </div>
      )}
      <p role="status" className="text-base/5.5 xl:ms-40">
        {isPhotoUnreadable ? (
          <span className="mt-2 block">
            This browser can’t open that file. Try a JPG or PNG.
          </span>
        ) : null}
      </p>
    </FieldSet>
  );
}

function ColorField() {
  const { accent, setAccent } = useLandingStore();
  return (
    <FieldSet className="gap-0 xl:block">
      <FieldLegend className={legendClassName}>Store color</FieldLegend>
      <RadioGroup
        aria-label="Store color"
        value={accent}
        onValueChange={(value) => {
          if (typeof value === "string") setAccent(value);
        }}
        className="flex w-auto gap-2 xl:ms-40"
      >
        {storeAccentPresets.map((preset) => (
          <label
            key={preset.hex}
            style={{ backgroundColor: preset.hex }}
            className={cn(
              "relative flex size-11 cursor-pointer items-center justify-center rounded-full border-2 border-(--store-accent-foreground)",
              ringClassName,
            )}
          >
            <RadioGroupItem
              value={preset.hex}
              aria-label={preset.label}
              className="absolute inset-0 aspect-auto size-full opacity-0"
            />
            {accent === preset.hex ? (
              <CheckIcon aria-hidden="true" className="size-5" />
            ) : null}
          </label>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}

function OwnerStrip() {
  const { lastSale, saleCount } = useLandingStore();
  const price = lastSale?.product.price ?? 0;

  return (
    <p
      aria-live="polite"
      className="flex min-h-15 items-center gap-4 px-4 py-2 text-base/5.5 max-[22rem]:min-h-20.5 sm:min-h-12 sm:px-5"
    >
      {lastSale ? (
        <React.Fragment key={saleCount}>
          <span className="min-w-0 flex-1">
            <span className="font-medium">
              Sold: {lastSale.product.name.en}
            </span>{" "}
            for {formatLandingPrice(price)}
          </span>
          <span className="shrink-0 text-end font-medium text-(--landing-frame-success)">
            {formatLandingPrice(price - getStripeFee(price))} to you
          </span>
        </React.Fragment>
      ) : (
        <span>
          Try it as a customer: press <span className="font-medium">+</span> to
          buy something.
        </span>
      )}
    </p>
  );
}

function StoreFrame({ domain }: { domain: string }) {
  const { slug } = useLandingStore();
  return (
    <div className="landing-frame">
      <p
        dir="ltr"
        className="flex h-10 items-center gap-2 px-4 text-base sm:px-5"
      >
        <LockIcon aria-hidden="true" className="size-4 shrink-0" />
        <span translate="no" className="truncate">
          {slug}.{domain}
        </span>
      </p>
      <StorePreview />
      <OwnerStrip />
    </div>
  );
}

export function LandingHero({
  domain,
  note,
}: {
  domain: string;
  note: string;
}) {
  const { name, setName } = useLandingStore();
  const router = useRouter();
  const createStoreHref = useCreateStoreHref();
  const nameRef = React.useRef<HTMLInputElement>(null);

  // Picks up a name typed before React hydrated the field.
  React.useEffect(() => {
    if (nameRef.current?.value) setName(nameRef.current.value);
  }, [setName]);

  return (
    <section aria-labelledby="hero-heading" className="hero landing-accent">
      <div className="wrap hero-grid">
        <div>
          <h1
            id="hero-heading"
            className="landing-display text-[clamp(2.125rem,10.5vw,2.5rem)]/[1] sm:text-6xl/[0.98] lg:text-[clamp(3rem,4.6vw,5.25rem)]/[0.98]"
          >
            {landingHeadlineLines.map((line) => (
              <span key={line} className="block whitespace-nowrap">
                {`${line} `}
              </span>
            ))}
          </h1>
          <p className="mt-4 max-w-[46ch] text-[1.0625rem]/6 text-balance sm:mt-6 sm:text-xl/8">
            Sell anything you make, on your own site, with no monthly fee.
          </p>

          <form
            className="mt-6 sm:mt-8"
            onSubmit={(event) => {
              event.preventDefault();
              router.push(createStoreHref);
            }}
          >
            <Field className="gap-2">
              <FieldLabel
                htmlFor="landing-store-name"
                className="text-base leading-5"
              >
                Name your store
              </FieldLabel>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  ref={nameRef}
                  id="landing-store-name"
                  value={name}
                  maxLength={maxLandingNameLength}
                  autoComplete="off"
                  placeholder="Fern & Clay"
                  onChange={(event) => setName(event.target.value)}
                  className={cn(inputClassName, "min-w-0 sm:flex-1")}
                />
                <CreateStoreButton />
              </div>
            </Field>
            {note ? (
              <p className="mt-3 text-[15px]/6 text-balance sm:text-base/6">
                {note}
              </p>
            ) : null}
          </form>
        </div>

        <div className="hero-store">
          <StoreFrame domain={domain} />
          <div className="hero-options">
            <GoodsField />
            <ColorField />
          </div>
        </div>
      </div>
    </section>
  );
}
