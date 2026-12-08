import { cn } from "@skateshop/ui/lib/utils";
import { LockIcon } from "lucide-react";

const addresses = [
  { slug: "kickflip", name: "Kickflip Supply", color: "#ffc800" },
  { slug: "rayo", name: "Rayo Skate", color: "#1d4ed8" },
  { slug: "your-shop", name: "Your shop", color: undefined },
];

export function AddressPreview({ domain }: { domain: string }) {
  return (
    <ul className="flex flex-col gap-2">
      {addresses.map((address) => (
        <li
          key={address.slug}
          className={cn(
            "flex h-9 items-center gap-2 rounded-full bg-card px-3.5 text-[13px] shadow-edge",
            !address.color &&
              "bg-transparent text-muted-foreground shadow-none outline-1 -outline-offset-1 outline-muted-foreground/40 outline-dashed",
          )}
        >
          <LockIcon className="size-3 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate">
            <span className={cn(address.color && "text-foreground")}>
              {address.slug}
            </span>
            <span className="text-muted-foreground">.{domain}</span>
          </span>
          {address.color ? (
            <span
              className="ms-auto size-2 shrink-0 rounded-full"
              style={{ backgroundColor: address.color }}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const languages = [
  { code: "en", name: "English", note: "Default, no prefix" },
  { code: "es", name: "Spanish", note: "/es" },
  { code: "de", name: "German", note: "/de" },
  { code: "ar", name: "Arabic", note: "/ar, right to left" },
];

export function LanguagePreview() {
  return (
    <ul className="flex flex-col rounded-xl bg-card text-[13px] shadow-edge">
      {languages.map((language) => (
        <li
          key={language.code}
          className="flex h-9 items-center gap-3 border-b px-3.5 last:border-b-0"
        >
          <span className="w-5 font-mono text-xs text-muted-foreground uppercase">
            {language.code}
          </span>
          <span>{language.name}</span>
          <span className="ms-auto truncate text-muted-foreground">
            {language.note}
          </span>
        </li>
      ))}
    </ul>
  );
}

const checkoutLines = [
  { label: 'Classic Deck, 8.25"', value: "$59.99" },
  { label: "Shipping", value: "$6.00" },
];

export function CheckoutPreview() {
  return (
    <div className="flex flex-col rounded-xl bg-card text-[13px] shadow-edge">
      <ul className="flex flex-col px-3.5 py-1.5">
        {checkoutLines.map((line) => (
          <li
            key={line.label}
            className="flex h-7 items-center justify-between"
          >
            <span className="text-soft-foreground">{line.label}</span>
            <span className="tabular-nums">{line.value}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-t px-3.5 py-2.5">
        <span className="font-medium">Total</span>
        <span className="font-medium tabular-nums">$65.99</span>
      </div>
      <div className="px-3.5 pb-3.5">
        <span className="flex h-9 items-center justify-center rounded-full bg-foreground text-background">
          Pay as a guest
        </span>
      </div>
    </div>
  );
}
