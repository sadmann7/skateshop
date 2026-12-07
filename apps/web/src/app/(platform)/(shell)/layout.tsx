import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";

import { PlatformHeader } from "@/components/platform-header";

export default function ShellLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <PlatformHeader />
      <div id={MAIN_CONTENT_ID}>{children}</div>
    </>
  );
}
