import type { Storefront } from "@/lib/storefront";

import { LogoMark } from "@/components/logo-mark";
import { getTranslator } from "@/lib/i18n";

export function StoreFooter({ storefront }: { storefront: Storefront }) {
  const t = getTranslator(storefront.locale);

  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-[13px] text-muted-foreground sm:h-[72px] sm:flex-row sm:items-center sm:justify-between sm:px-10 sm:py-0">
        <span className="wrap-anywhere">{storefront.store.name}</span>
        <span className="inline-flex items-center gap-1.5">
          <LogoMark className="size-3.5 text-muted-foreground [&_circle]:fill-current" />
          {t("store.runsOn")}
        </span>
      </div>
    </footer>
  );
}
