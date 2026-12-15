import { getDirection, isLocale } from "./locales.ts";

export function formatPrice(amount: number, currency: string, locale: string) {
  // Keep prices in Latin digits in RTL locales so amounts match the store design and stay left-to-right.
  const numberLocale =
    isLocale(locale) && getDirection(locale) === "rtl" ? "en-US" : locale;
  const format = new Intl.NumberFormat(numberLocale, {
    style: "currency",
    currency: currency.toUpperCase(),
  });
  const { maximumFractionDigits = 2 } = format.resolvedOptions();
  return format.format(amount / 10 ** maximumFractionDigits);
}

export function getLanguageName(locale: string) {
  const name = new Intl.DisplayNames([locale], { type: "language" }).of(locale);
  return name && name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

export function isolate(value: string) {
  // First-strong isolate characters, for text that can't hold a <bdi>.
  return `\u2068${value}\u2069`;
}

export function toMajorUnits(amount: number, currency: string) {
  const { maximumFractionDigits = 2 } = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).resolvedOptions();
  return (amount / 10 ** maximumFractionDigits).toFixed(maximumFractionDigits);
}
