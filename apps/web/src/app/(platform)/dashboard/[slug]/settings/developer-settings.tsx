import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

export function DeveloperSettings({ slug }: { slug: string }) {
  const links = [
    {
      href: `/dashboard/${slug}/settings/api-keys`,
      label: "API keys",
      description: "Let other tools read and update products and orders.",
    },
    {
      href: `/dashboard/${slug}/settings/webhooks`,
      label: "Webhooks",
      description: "Send orders, products and stock changes to other tools.",
    },
  ];

  return (
    <section
      aria-labelledby="settings-developers-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="border-b border-border px-5 py-4">
        <h2
          id="settings-developers-heading"
          className="text-sm leading-4.5 font-medium text-foreground"
        >
          Integrations
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Connect email, shipping, accounting and other tools to this store.
        </p>
      </div>
      <ul className="divide-y divide-border">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="flex items-center gap-4 px-5 py-3.5 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm leading-4.5 font-medium text-foreground">
                  {link.label}
                </span>
                <span className="text-[0.8125rem] leading-4.5 text-muted-foreground">
                  {link.description}
                </span>
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
