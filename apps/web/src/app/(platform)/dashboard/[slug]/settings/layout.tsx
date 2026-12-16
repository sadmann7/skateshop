import { Main } from "@skateshop/ui/components/main";

import { SettingsNav } from "./settings-nav";

export default function SettingsLayout({
  children,
}: LayoutProps<"/dashboard/[slug]/settings">) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8 [:root:has(&)]:scroll-pb-36">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl leading-7.5 font-semibold tracking-tight text-foreground">
          Settings
        </h1>
        <SettingsNav />
      </div>
      <div className="flex min-w-0 flex-col gap-6 md:gap-8">{children}</div>
    </Main>
  );
}
