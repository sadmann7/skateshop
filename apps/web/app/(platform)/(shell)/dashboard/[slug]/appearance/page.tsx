import { headers } from "next/headers";

import { StoreAppearanceForm } from "@/components/store-appearance-form";
import { isLocale } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

export default async function AppearancePage({
  params,
}: PageProps<"/dashboard/[slug]/appearance">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";
  const rootDomain = getRootDomain();
  const storeUrl = getStoreUrl(store.slug, host, rootDomain);
  const displayHost = `${store.slug}.${rootDomain}`;
  const locales = store.locales.filter(isLocale);
  const defaultLocale = isLocale(store.defaultLocale)
    ? store.defaultLocale
    : (locales[0] ?? "en");

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold tracking-tight font-stretch-semi-expanded">
          Make it yours
        </h2>
        <p className="text-sm text-muted-foreground">
          Changes show on {displayHost} as soon as you save.
        </p>
      </div>
      <StoreAppearanceForm
        store={{
          slug: store.slug,
          name: store.name,
          description: store.description,
          defaultLocale,
          locales: locales.length > 0 ? locales : [defaultLocale],
          logo: store.logo,
          accentColor: store.accentColor,
          coverImage: store.coverImage,
          coverHeadline: store.coverHeadline,
          coverTagline: store.coverTagline,
        }}
        displayHost={displayHost}
        storeUrl={storeUrl}
      />
    </section>
  );
}
