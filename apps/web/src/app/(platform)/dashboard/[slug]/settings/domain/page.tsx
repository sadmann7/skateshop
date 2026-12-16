import type { Metadata } from "next";

import { Suspense } from "react";

import { getDomains } from "@/lib/domains";
import { requireOwnerStore } from "@/lib/owner-store";
import { checkStoreDomain } from "@/lib/store-domain";

import { PageHeader } from "../../page-header";
import { DomainSettings } from "../domain-settings";
import { SettingsSectionSkeleton } from "../settings-skeleton";

export const metadata: Metadata = { title: "Domain settings" };

type DomainParams = PageProps<"/dashboard/[slug]/settings/domain">["params"];

export default function DomainSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings/domain">) {
  return (
    <>
      <PageHeader
        level={2}
        isTitleHidden
        title="Domain"
        description="Serve the store from a domain you own."
      />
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
  const store = await requireOwnerStore(slug);
  const { status } = await checkStoreDomain(store, {});
  return (
    <DomainSettings
      storeSlug={store.slug}
      initialStatus={status}
      canUseApex={getDomains()?.capabilities.apexDomains ?? true}
    />
  );
}
