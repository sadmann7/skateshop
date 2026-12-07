import { FlaskConicalIcon } from "lucide-react";

import type { Storefront } from "@/lib/storefront";

import { getDemoStoreMode } from "@/lib/demo-store";
import { getTranslator } from "@/lib/i18n";
import { isStripeLiveMode } from "@/lib/stripe";

export function DemoStoreBanner({ storefront }: { storefront: Storefront }) {
  const mode = getDemoStoreMode(storefront.store, isStripeLiveMode());
  if (!mode) return null;

  const t = getTranslator(storefront.locale);

  return (
    <aside
      aria-label={t("demo.label")}
      className="border-b bg-muted/60 text-[13px] text-muted-foreground"
    >
      <p className="mx-auto flex max-w-7xl items-start gap-2 px-4 py-2 text-pretty sm:items-center sm:px-10">
        <FlaskConicalIcon
          aria-hidden="true"
          className="mt-0.5 size-3.5 shrink-0 sm:mt-0"
        />
        <span>
          <span className="font-medium text-foreground">{t("demo.label")}</span>
          <span aria-hidden="true"> · </span>
          {mode === "live"
            ? t("demo.live")
            : t.rich("demo.test", {
                card: (chunks) => (
                  <span
                    dir="ltr"
                    className="font-mono whitespace-nowrap text-foreground tabular-nums"
                  >
                    {chunks}
                  </span>
                ),
              })}
        </span>
      </p>
    </aside>
  );
}
