import { cn } from "@skateshop/ui/lib/utils";

export const accountLabel =
  "text-[13px]/5 font-medium text-(--s-foreground) lg:text-sm/5";

export const accountInput =
  "w-full rounded-(--s-radius-button) border-0 bg-(--s-background) px-3 text-base/6 text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-shadow outline-none placeholder:text-(--s-soft) focus-visible:shadow-[inset_0_0_0_1px_var(--s-foreground)] focus-visible:ring-2 focus-visible:ring-(--s-ring) aria-invalid:shadow-[inset_0_0_0_1px_var(--s-error)] lg:text-[15px]/6";

export const accountSecondaryButton =
  "inline-flex h-9 items-center justify-center rounded-(--s-radius-button) bg-(--s-background) px-3.5 text-sm/5 font-medium text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-colors hover:bg-(--s-tile) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) disabled:opacity-60";

export const accountTextButton =
  "text-sm/5 text-(--s-body) underline underline-offset-4 transition-colors hover:text-(--s-foreground) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) disabled:opacity-60";

export function getPrimaryButtonProps(hasAccent: boolean, className?: string) {
  return {
    style: hasAccent
      ? {
          backgroundColor: "var(--store-accent)",
          color: "var(--store-accent-foreground)",
          boxShadow: "var(--s-accent-edge)",
        }
      : undefined,
    className: cn(
      "h-12 w-full rounded-(--s-radius-button) border-0 text-[15px]/5 font-medium transition-[background-color,opacity] duration-150 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--s-ring) focus-visible:outline-solid lg:h-11 lg:text-base/6 forced-colors:border",
      hasAccent
        ? "hover:bg-(--store-accent-hover)!"
        : "bg-(--s-action) text-(--s-action-foreground) hover:bg-(--s-action-hover)",
      className,
    ),
  };
}
