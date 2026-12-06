import { buttonVariants } from "@skateshop/ui/components/button";

export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorForeground: "var(--foreground)",
    colorMuted: "var(--muted)",
    colorMutedForeground: "var(--muted-foreground)",
    colorBackground: "var(--card)",
    colorInput: "var(--background)",
    colorInputForeground: "var(--foreground)",
    colorNeutral: "var(--foreground)",
    colorBorder: "var(--border)",
    colorRing: "var(--ring)",
    colorDanger: "var(--destructive)",
    fontFamily: "var(--font-sans)",
    borderRadius: "var(--radius)",
    fontWeight: { normal: 400, medium: 500, semibold: 500, bold: 500 },
  },
  layout: {
    socialButtonsPlacement: "top" as const,
    socialButtonsVariant: "blockButton" as const,
  },
  elements: {
    cardBox: "!shadow-edge rounded-xl max-sm:!shadow-none max-sm:w-full",
    card: "!shadow-none !bg-card",
    footer: "!bg-none !bg-card border-t border-border",
    formButtonPrimary: buttonVariants(),
    socialButtonsBlockButton: buttonVariants({ variant: "outline" }),
  },
};
