export function formatPrice(amount: number, currency: string, locale: string) {
  const format = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
  });
  const { maximumFractionDigits = 2 } = format.resolvedOptions();
  return format.format(amount / 10 ** maximumFractionDigits);
}

export function getLanguageName(locale: string) {
  return new Intl.DisplayNames([locale], { type: "language" }).of(locale);
}
