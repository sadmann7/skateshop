import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { getTextLanguage } from "@/lib/locales";
import { collectionPath, type Storefront } from "@/lib/storefront";

interface CollectionNavProps {
  storefront: Storefront;
  collections: { id: string; name: string; locale: string; slug: string }[];
  currentId?: string;
  label: string;
  allLabel: string;
  isWrapped?: boolean;
}

export function CollectionNav({
  storefront,
  collections,
  currentId,
  label,
  allLabel,
  isWrapped = false,
}: CollectionNavProps) {
  if (collections.length === 0) return null;

  const links = [
    { id: "", name: allLabel, href: storefront.href(), textLanguage: {} },
    ...collections.map((collection) => ({
      id: collection.id,
      name: collection.name,
      href: storefront.href(collectionPath(collection.slug)),
      textLanguage: getTextLanguage(collection.locale, storefront.locale),
    })),
  ];

  return (
    <nav
      aria-label={label}
      className={cn(
        !isWrapped &&
          "-mx-4 [scrollbar-width:none] overflow-x-auto px-4 md:mx-0 md:overflow-visible md:px-0",
      )}
    >
      <ul
        className={cn(
          "flex gap-1.5 md:gap-2",
          isWrapped ? "flex-wrap" : "w-max md:w-auto md:flex-wrap",
        )}
      >
        {links.map((link) => {
          const isCurrent = link.id === currentId;
          return (
            <li key={link.id || "all"}>
              <Link
                href={link.href}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center rounded-(--s-radius-button) px-3 text-[13px]/5 whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none md:h-9 md:px-3.5 md:text-sm/5",
                  isCurrent
                    ? "bg-(--s-foreground) font-medium text-(--s-background)"
                    : "text-(--s-body) shadow-[inset_0_0_0_1px_var(--s-control-line)] hover:bg-(--s-subtle) hover:text-(--s-foreground)",
                )}
              >
                <span {...link.textLanguage}>{link.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
