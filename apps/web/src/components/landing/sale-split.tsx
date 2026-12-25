"use client";

import { Field, FieldLabel } from "@skateshop/ui/components/field";
import { Slider } from "@skateshop/ui/components/slider";
import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import * as React from "react";

import { defaultLandingAccent } from "@/lib/landing-choices";

import { getStripeFee } from "./goods";
import { githubUrl, linkClassName } from "./landing-links";
import { formatLandingPrice, useLandingStore } from "./landing-store";

const minPrice = 500;
const maxPrice = 20_000;

export function SaleSplit({ lead }: { lead: string }) {
  const { accent, featured, goods } = useLandingStore();
  const [override, setOverride] = React.useState<{
    productId: string;
    basePrice: number;
    price: number;
  } | null>(null);

  const price =
    override?.productId === featured.id && override.basePrice === featured.price
      ? override.price
      : featured.price;
  const fee = getStripeFee(price);
  const kept = price - fee;
  const share = (kept / price) * 100;
  const name = featured.name.en || goods.label;

  return (
    <section aria-labelledby="money-heading" id="money">
      <div className="wrap">
        <h2 id="money-heading" className="landing-heading max-w-[18ch]">
          Sell it for {formatLandingPrice(price)}, keep{" "}
          {formatLandingPrice(kept)}
        </h2>
        <p className="landing-lead mt-5">{lead}</p>

        <div className="mt-10 grid gap-6 sm:mt-14 lg:grid-cols-12">
          <div className="flex items-end gap-4 lg:order-last lg:col-span-3 lg:block">
            <div className="relative aspect-4/5 w-28 shrink-0 overflow-hidden rounded-lg bg-muted lg:w-full">
              {featured.image ? (
                <Image
                  src={featured.image}
                  alt={name}
                  fill
                  sizes="(min-width: 1024px) 300px, 112px"
                  className="object-cover"
                />
              ) : (
                <ImageIcon aria-hidden="true" className="m-auto size-8" />
              )}
            </div>
            <Field className="gap-3 lg:hidden">
              <PriceSlider
                price={price}
                basePrice={featured.price}
                onPriceChange={changePrice}
              />
            </Field>
          </div>
          <div className="flex min-w-0 flex-col justify-between gap-8 lg:col-span-9">
            <div>
              <div aria-hidden="true" className="flex h-36 gap-1 sm:h-52">
                <div
                  style={{ width: `${share}%` }}
                  className="landing-accent landing-edge flex items-end overflow-hidden rounded-s-lg px-5 py-4 sm:px-7 sm:py-6"
                >
                  <span className="landing-display text-6xl/[0.8] tracking-tighter tabular-nums sm:text-8xl/[0.8] xl:text-9xl/[0.8]">
                    {formatLandingPrice(kept)}
                  </span>
                </div>
                <div
                  className={cn(
                    "min-w-1 flex-1 rounded-e-lg",
                    accent === defaultLandingAccent
                      ? "bg-muted-foreground"
                      : "bg-foreground",
                  )}
                />
              </div>
              <dl className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-3">
                <SplitRow label="You" amount={kept}>
                  It goes to your own Stripe account.
                </SplitRow>
                <SplitRow label="Stripe" amount={fee}>
                  2.9% + 30¢, its US price for cards. Other countries differ.
                </SplitRow>
                <SplitRow label="skateshop" amount={0}>
                  No fee is taken, and{" "}
                  <a href={githubUrl} className={linkClassName}>
                    the code is public
                  </a>{" "}
                  so you can check.
                </SplitRow>
              </dl>
            </div>
            <Field className="gap-3 max-lg:hidden">
              <PriceSlider
                price={price}
                basePrice={featured.price}
                onPriceChange={changePrice}
              />
            </Field>
          </div>
        </div>
      </div>
    </section>
  );

  function changePrice(next: number) {
    setOverride({
      productId: featured.id,
      basePrice: featured.price,
      price: next,
    });
  }
}

function PriceSlider({
  price,
  basePrice,
  onPriceChange,
}: {
  price: number;
  basePrice: number;
  onPriceChange: (price: number) => void;
}) {
  const labelId = React.useId();
  return (
    <>
      <FieldLabel id={labelId} className="text-base">
        Your price: {formatLandingPrice(price)}
      </FieldLabel>
      <Slider
        aria-labelledby={labelId}
        format={(value) => formatLandingPrice(value)}
        min={Math.min(minPrice, basePrice)}
        max={Math.max(maxPrice, basePrice)}
        step={100}
        value={[price]}
        onValueChange={(value) => {
          const next = Array.isArray(value) ? value[0] : value;
          if (typeof next === "number") onPriceChange(next);
        }}
        className="landing-slider"
      />
    </>
  );
}

function SplitRow({
  label,
  amount,
  children,
}: {
  label: string;
  amount: number;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="flex items-baseline justify-between gap-4 text-xl/7 font-medium sm:block">
        {label}
        <span className="tabular-nums sm:ms-3">
          {formatLandingPrice(amount)}
        </span>
      </dt>
      <dd className="mt-1 text-base/6 text-pretty text-soft-foreground">
        {children}
      </dd>
    </div>
  );
}
