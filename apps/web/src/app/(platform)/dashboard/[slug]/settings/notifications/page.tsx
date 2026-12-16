import type { Metadata } from "next";

import { Suspense } from "react";

import { requireOwnerStore } from "@/lib/owner-store";

import { PageHeader } from "../../page-header";
import { updateStorePreferencesAction } from "../actions";
import { EmailAlerts } from "../email-alerts";
import { SettingsSaveForm } from "../settings-save-form";
import { SettingsSectionSkeleton } from "../settings-skeleton";

export const metadata: Metadata = { title: "Notification settings" };

type NotificationsParams =
  PageProps<"/dashboard/[slug]/settings/notifications">["params"];

export default function NotificationSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings/notifications">) {
  return (
    <>
      <PageHeader
        level={2}
        isTitleHidden
        title="Notifications"
        description="Emails your store sends to buyers and to you, besides order updates."
      />
      <Suspense
        fallback={<SettingsSectionSkeleton bodyHeight="h-44 sm:h-28" />}
      >
        <Notifications params={params} />
      </Suspense>
    </>
  );
}

async function Notifications({ params }: { params: NotificationsParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  return (
    <SettingsSaveForm
      id="notification-settings-form"
      action={updateStorePreferencesAction.bind(null, store.slug)}
    >
      <EmailAlerts
        initialValues={{
          hasAbandonedCartReminders: store.hasAbandonedCartReminders,
          lowStockThreshold: store.lowStockThreshold,
        }}
      />
    </SettingsSaveForm>
  );
}
