import type { Storefront } from "@/lib/storefront";

import { getTranslator } from "@/lib/i18n";

export function StoreFooter({ storefront }: { storefront: Storefront }) {
  const t = getTranslator(storefront.locale);

  return (
    <footer className="border-t border-(--s-line) bg-(--s-background)">
      <div className="mx-auto flex max-w-360 flex-col gap-1.5 px-4 py-6 md:flex-row md:items-center md:justify-between md:gap-4 md:px-6 md:py-8 lg:px-12">
        <span className="font-(family-name:--s-footer-name-font) text-xs/4 font-medium wrap-anywhere text-(--s-foreground) [text-transform:var(--s-footer-name-case)] md:text-xs/5">
          {storefront.store.name}
        </span>
        <span className="s-ui text-xs/4 text-(--s-soft) md:text-xs/5">
          {t("store.runsOn")}
        </span>
      </div>
    </footer>
  );
}
