import type { Metadata } from "next";

import { Suspense } from "react";

import { getDomains } from "@/lib/domains";
import { requireStoreAccess } from "@/lib/store-access";
import { checkStoreDomain } from "@/lib/store-domain";

import { DomainSettings } from "../domain-settings";
import { SettingsHeader } from "../settings-header";
import { SettingsSectionSkeleton } from "../settings-skeleton";

export const metadata: Metadata = { title: "Domain settings" };

type DomainParams = PageProps<"/dashboard/[slug]/settings/domain">["params"];

export default function DomainSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings/domain">) {
  return (
    <>
      <SettingsHeader description="The address buyers use to reach this store." />
      <Suspense
        fallback={<SettingsSectionSkeleton bodyHeight="h-40 sm:h-28" />}
      >
        <Domain params={params} />
      </Suspense>
    </>
  );
}

async function Domain({ params }: { params: DomainParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "domain");
  const { status } = await checkStoreDomain(store, {});
  return (
    <DomainSettings
      storeSlug={store.slug}
      initialStatus={status}
      canUseApex={getDomains()?.capabilities.apexDomains ?? true}
    />
  );
}
