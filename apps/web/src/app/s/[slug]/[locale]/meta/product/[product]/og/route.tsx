import { getStoreProduct } from "@skateshop/db/storefront";
import { ImageResponse } from "next/og";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getDirection } from "@/lib/locales";
import {
  fetchOgImageDataUri,
  getStoreInitial,
  getStoreOgFontFamily,
  getStoreOgPalette,
  hasArabicScript,
  loadStoreOgFonts,
  ogSize,
  OgStoreTile,
  OgText,
  storeImageHeaders,
  storeOgColors,
  storeOgFonts,
} from "@/lib/og";
import { getStorefront } from "@/lib/storefront";
import { decodeSegment, getRootDomain } from "@/lib/tenancy";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/s/[slug]/[locale]/meta/product/[product]/og">,
) {
  const { slug, locale, product: rawProduct } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return new Response(null, { status: 404 });

  const product = await getStoreProduct(
    await getDb(),
    storefront.store,
    storefront.locale,
    decodeSegment(rawProduct),
  );
  if (!product) return new Response(null, { status: 404 });

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const address = `${slug}.${getRootDomain()}`;
  const palette = getStoreOgPalette(store.accentColor);
  const initial = getStoreInitial(store);
  const isRtl = getDirection(storefront.locale) === "rtl";

  const prices = product.variants.map((variant) => variant.price);
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const hasMultiplePrices = new Set(prices).size > 1;
  const isSoldOut = product.variants.every(
    (variant) => variant.inventory === 0,
  );
  const formattedPrice = formatPrice(
    minPrice,
    store.currency,
    storefront.locale,
  );
  const pricePrefix =
    !isSoldOut && hasMultiplePrices ? t("store.fromLabel") : null;
  const soldOutLabel = isSoldOut ? t("store.soldOut") : null;

  const [logoDataUri, productImageDataUri] = await Promise.all([
    fetchOgImageDataUri(store.logo),
    fetchOgImageDataUri(product.images[0]?.url),
  ]);

  const hasPhoto = Boolean(productImageDataUri);
  const isArabicProduct = hasArabicScript(product.name);
  const titleSize = hasPhoto
    ? isArabicProduct
      ? 56
      : product.name.length > 26
        ? 52
        : 64
    : isArabicProduct
      ? 72
      : product.name.length > 30
        ? 68
        : 84;

  const textForFonts = `${initial}${store.name}${product.name}${pricePrefix ?? ""}${soldOutLabel ?? ""}…`;
  const fonts = await loadStoreOgFonts(
    textForFonts,
    `${isSoldOut ? "" : formattedPrice}${address}`,
  );

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: isRtl ? "row-reverse" : "row",
        justifyContent: "space-between",
        alignItems: "stretch",
        gap: 48,
        width: "100%",
        height: "100%",
        padding: 72,
        backgroundColor: palette.background,
        color: palette.foreground,
        fontFamily: getStoreOgFontFamily(textForFonts),
      }}
    >
      <div
        style={{
          display: "flex",
          flex: 1,
          minWidth: 0,
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: isRtl ? "flex-end" : "flex-start",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: isRtl ? "row-reverse" : "row",
            alignItems: "center",
            gap: 16,
          }}
        >
          <OgStoreTile
            initial={initial}
            size={52}
            backgroundColor={palette.tileBackground}
            color={palette.tileForeground}
            logoDataUri={logoDataUri}
          />
          <OgText
            text={store.name}
            fontSize={32}
            lineHeight={1.2}
            maxWidth={hasPhoto ? 440 : 960}
            maxLines={1}
            letterSpacing="-0.03em"
            isBlock={false}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: isRtl ? "flex-end" : "flex-start",
            gap: 20,
            width: "100%",
          }}
        >
          <OgText
            text={product.name}
            fontSize={titleSize}
            lineHeight={isArabicProduct ? 1.25 : 1.08}
            letterSpacing="-0.02em"
          />

          <div
            style={{
              display: "flex",
              flexDirection: isRtl ? "row-reverse" : "row",
              alignItems: "baseline",
              fontSize: 34,
            }}
          >
            {soldOutLabel ? (
              <OgText
                text={soldOutLabel}
                fontSize={30}
                lineHeight={1.2}
                maxLines={1}
                letterSpacing="0em"
                fontWeight={400}
                color={palette.mutedForeground}
                isBlock={false}
              />
            ) : (
              <>
                {pricePrefix ? (
                  <div
                    style={{
                      display: "flex",
                      ...(isRtl ? { marginLeft: 14 } : { marginRight: 14 }),
                    }}
                  >
                    <OgText
                      text={pricePrefix}
                      fontSize={28}
                      lineHeight={1.2}
                      maxLines={1}
                      letterSpacing="0em"
                      fontWeight={400}
                      color={palette.mutedForeground}
                      isBlock={false}
                    />
                  </div>
                ) : null}
                <span
                  style={{
                    fontFamily: storeOgFonts.body.family,
                    fontWeight: 400,
                  }}
                >
                  {formattedPrice}
                </span>
              </>
            )}
          </div>
        </div>

        <div
          style={{
            fontFamily: storeOgFonts.body.family,
            fontSize: 22,
            fontWeight: 400,
            color: palette.mutedForeground,
          }}
        >
          {address}
        </div>
      </div>

      {productImageDataUri ? (
        <div
          style={{
            display: "flex",
            flexShrink: 0,
            width: 486,
            height: 486,
            borderRadius: 16,
            overflow: "hidden",
            backgroundColor: storeOgColors.tile,
            border: "1px solid rgba(0, 0, 0, 0.08)",
          }}
        >
          {/* oxlint-disable-next-line nextjs/no-img-element -- Satori requires plain img elements inside ImageResponse. */}
          <img
            src={productImageDataUri}
            alt=""
            width={486}
            height={486}
            style={{ width: 486, height: 486, objectFit: "cover" }}
          />
        </div>
      ) : null}
    </div>,
    {
      ...ogSize,
      fonts,
      headers: storeImageHeaders,
    },
  );
}
