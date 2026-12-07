import { LogoMark } from "@/components/logo-mark";

export function PlatformFooter({ demoStoreUrl }: { demoStoreUrl?: string }) {
  return (
    <footer>
      <div className="mx-auto flex max-w-360 flex-col gap-3 px-4 py-8 text-[13px] leading-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-10">
        <p className="flex items-center gap-2 text-muted-foreground">
          <LogoMark className="size-4.5 shrink-0" />
          Open source under the MIT license.
        </p>
        <nav aria-label="Project" className="flex gap-5 text-soft-foreground">
          {demoStoreUrl ? (
            <a
              href={demoStoreUrl}
              className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Demo store
            </a>
          ) : null}
          <a
            href="https://github.com/sadmann7/skateshop"
            className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
