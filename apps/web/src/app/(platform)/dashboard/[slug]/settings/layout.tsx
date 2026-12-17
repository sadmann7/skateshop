import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { requireStoreAccess } from "@/lib/store-access";

import { SettingsNav } from "./settings-nav";

async function RoleSettingsNav({
  params,
}: {
  params: LayoutProps<"/dashboard/[slug]/settings">["params"];
}) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "settings");
  return <SettingsNav role={store.role} />;
}

export default function SettingsLayout({
  children,
  params,
}: LayoutProps<"/dashboard/[slug]/settings">) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8 [:root:has(&)]:scroll-pb-36">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl leading-7.5 font-semibold tracking-tight text-foreground">
          Settings
        </h1>
        <Suspense fallback={<SettingsNav role="admin" />}>
          <RoleSettingsNav params={params} />
        </Suspense>
      </div>
      <div className="flex min-w-0 flex-col gap-6 md:gap-8">{children}</div>
    </Main>
  );
}
