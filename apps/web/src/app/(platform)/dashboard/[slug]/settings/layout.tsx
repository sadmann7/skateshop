import { Main } from "@skateshop/ui/components/main";

import { SettingsNav } from "./settings-nav";

export default function SettingsLayout({
  children,
}: LayoutProps<"/dashboard/[slug]/settings">) {
  return (
    <Main className="mx-auto grid w-full max-w-5xl grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-10 [:root:has(&)]:scroll-pb-36">
      <SettingsNav />
      <div className="flex min-w-0 flex-col gap-6 md:gap-8">{children}</div>
    </Main>
  );
}
