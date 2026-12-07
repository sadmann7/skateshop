import { PlatformHeader } from "@/components/platform-header";

export default function ShellLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <PlatformHeader />
      {children}
    </>
  );
}
