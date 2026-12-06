import { LogoMark } from "@/components/logo-mark";

export function PlatformFooter({ demoStoreUrl }: { demoStoreUrl?: string }) {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-2">
          <LogoMark className="size-5" />
          Open source under the MIT license.
        </p>
        <nav aria-label="Project" className="flex gap-5">
          {demoStoreUrl ? (
            <a
              href={demoStoreUrl}
              className="transition-colors hover:text-foreground"
            >
              Demo store
            </a>
          ) : null}
          <a
            href="https://github.com/sadmann7/skateshop"
            className="transition-colors hover:text-foreground"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
