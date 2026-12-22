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
import { CameraIcon, CheckIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { storeAccentPresets } from "@/lib/store-branding";

import { CreateStoreButton } from "./create-store-button";
import { getStripeFee, goodsPresets } from "./goods";
import { landingHeadlineLines } from "./landing-links";
import { formatLandingPrice, useLandingStore } from "./landing-store";
import { StorePreview } from "./store-preview";

const ringClassName =
  "outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-current has-focus-visible:outline-solid";

const chipClassName = cn(
  "relative inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-current px-4 text-[15px] font-medium transition-colors",
  ringClassName,
);

const inputClassName =
  "h-12 border-0 bg-white px-4 text-lg text-neutral-950 shadow-none placeholder:text-neutral-500 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current focus-visible:outline-solid md:text-lg dark:bg-white";

const legendClassName = "mb-2 text-[15px] leading-5 font-medium";

function GoodsField() {
  const { goods, own, chooseGoods, choosePhoto, updateOwn } = useLandingStore();
  const fileRef = React.useRef<HTMLInputElement>(null);

  return (
    <FieldSet className="gap-0">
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
          if (file) choosePhoto(file);
          event.target.value = "";
        }}
      />
      {own ? (
        <div className="flex gap-2">
          <Input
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
              className="pointer-events-none absolute inset-y-0 inset-s-4 flex items-center text-neutral-500"
            >
              $
            </span>
            <Input
              aria-label="Price in dollars"
              inputMode="numeric"
              maxLength={4}
              value={own.price === 0 ? "" : String(own.price / 100)}
              onChange={(event) =>
                updateOwn({
                  price: Number(event.target.value.replace(/\D/g, "")) * 100,
                })
              }
              className={cn(inputClassName, "h-11 ps-8 text-base md:text-base")}
            />
          </span>
          <button
            type="button"
            aria-label="Remove your photo"
            onClick={() => chooseGoods(goodsPresets[0].id)}
            className={cn(
              chipClassName,
              "w-11 shrink-0 justify-center px-0 focus-visible:outline-2 focus-visible:outline-solid",
            )}
          >
            <XIcon aria-hidden="true" className="size-4.5" />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <RadioGroup
            aria-label="Example products"
            value={goods.id}
            onValueChange={(value) => {
              if (typeof value === "string") chooseGoods(value);
            }}
            className="flex w-auto flex-wrap gap-2"
          >
            {goodsPresets.map((preset) => (
              <label
                key={preset.id}
                className={cn(
                  chipClassName,
                  "has-data-checked:bg-(--store-accent-foreground) has-data-checked:text-(--store-accent) has-data-checked:outline-(--store-accent-foreground)",
                )}
              >
                <RadioGroupItem
                  value={preset.id}
                  className="absolute inset-0 aspect-auto size-full opacity-0"
                />
                {preset.label}
              </label>
            ))}
          </RadioGroup>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={cn(
              chipClassName,
              "border-dashed focus-visible:outline-2 focus-visible:outline-solid",
            )}
          >
            <CameraIcon aria-hidden="true" className="size-4.5" />
            Use my photo
          </button>
        </div>
      )}
    </FieldSet>
  );
}

function ColorField() {
  const { accent, setAccent } = useLandingStore();
  return (
    <FieldSet className="gap-0">
      <FieldLegend className={legendClassName}>Store color</FieldLegend>
      <RadioGroup
        aria-label="Store color"
        value={accent}
        onValueChange={(value) => {
          if (typeof value === "string") setAccent(value);
        }}
        className="flex w-auto gap-2"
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
              className="absolute inset-0 aspect-auto size-full opacity-0"
            />
            <span className="sr-only">{preset.label}</span>
            {accent === preset.hex ? (
              <CheckIcon aria-hidden="true" className="size-5" />
            ) : null}
          </label>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}

function OwnerStrip({ className }: { className?: string }) {
  const { lastSale } = useLandingStore();
  const price = lastSale?.product.price ?? 0;

  return (
    <div
      className={cn(
        "flex min-h-16 items-center gap-x-4 rounded-xl bg-background px-4 py-2 text-[15px]/5 text-foreground sm:px-5",
        className,
      )}
    >
      <p aria-live="polite" className="flex w-full items-center gap-4">
        {lastSale ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="font-medium">
                Sold: {lastSale.product.name.en}
              </span>{" "}
              for {formatLandingPrice(price)}
            </span>
            <span className="shrink-0 text-end font-medium text-success">
              {formatLandingPrice(price - getStripeFee(price))} to you
            </span>
          </>
        ) : (
          <span>
            Press <span className="font-medium">+</span> to buy something from
            your store.
          </span>
        )}
      </p>
    </div>
  );
}

export function LandingHero({
  domain,
  lead,
  note,
  header,
}: {
  domain: string;
  lead: string;
  note: string;
  header: React.ReactNode;
}) {
  const { name, setName } = useLandingStore();
  const router = useRouter();
  const buttonRef = React.useRef<HTMLDivElement>(null);

  return (
    <section
      aria-labelledby="hero-heading"
      data-enter=""
      className="hero landing-accent"
    >
      {header}
      <div className="wrap hero-text hero-grid">
        <div className="hero-words">
          <h1
            id="hero-heading"
            className="landing-display text-[2.5rem]/[1] tracking-[-0.045em] text-balance min-[1800px]:text-[5.25rem]/[0.98] sm:text-6xl/[0.98] lg:text-5xl/[1] xl:text-[4.25rem]/[0.98]"
          >
            {landingHeadlineLines.map((line) => (
              <span key={line} className="block text-balance">
                {`${line} `}
              </span>
            ))}
          </h1>
          <p className="hero__lead mt-4 max-w-[46ch] text-[1.0625rem]/6 text-pretty sm:mt-6 sm:text-xl/8">
            {lead}
          </p>
        </div>

        <form
          className="hero-form"
          onSubmit={(event) => {
            event.preventDefault();
            const href = buttonRef.current
              ?.querySelector("a")
              ?.getAttribute("href");
            if (href) router.push(href);
          }}
        >
          <Field className="gap-2">
            <FieldLabel
              htmlFor="landing-store-name"
              className="text-[15px] leading-5"
            >
              Name your store
            </FieldLabel>
            <div
              className="btn-row flex flex-col gap-2 sm:flex-row"
              ref={buttonRef}
            >
              <Input
                id="landing-store-name"
                value={name}
                maxLength={60}
                autoComplete="off"
                placeholder="Fern & Clay"
                onChange={(event) => setName(event.target.value)}
                className={cn(inputClassName, "min-w-0 sm:flex-1")}
              />
              <CreateStoreButton className="landing-button" />
            </div>
          </Field>
          {note ? (
            <p className="mt-3 max-w-[54ch] text-base/6 text-pretty">{note}</p>
          ) : null}
        </form>

        <div className="hero-store hero__media">
          <StorePreview domain={domain} className="shadow-(--landing-lift)" />
          <OwnerStrip className="shadow-(--landing-lift)" />
        </div>

        <div className="hero-options">
          <GoodsField />
          <ColorField />
        </div>
      </div>
    </section>
  );
}
