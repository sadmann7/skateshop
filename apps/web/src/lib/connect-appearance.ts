import type { AppearanceOptions, CssFontSource } from "@stripe/connect-js";

// Stripe's iframes can't read the page's CSS variables or next/font files, so
// the font comes from a stylesheet Stripe loads itself and colors are resolved values.
export const connectFonts: CssFontSource[] = [
  {
    cssSrc:
      "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap",
  },
];

const tokenNames = [
  "background",
  "card",
  "foreground",
  "muted-foreground",
  "soft-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "muted",
  "border",
  "input",
  "ring",
  "destructive",
  "success",
  "warning",
] as const;

type TokenName = (typeof tokenNames)[number];
export type ConnectTokens = Record<TokenName, string>;

export function withAlpha(color: string, alpha: number) {
  const channels = color.match(/[\d.]+/g);
  if (!channels || channels.length < 3) return color;
  const [red, green, blue] = channels;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function getConnectAppearance(tokens: ConnectTokens): AppearanceOptions {
  return {
    overlays: "dialog",
    variables: {
      fontFamily: "Geist, system-ui, sans-serif",
      fontSizeBase: "14px",
      borderRadius: "8px",
      buttonBorderRadius: "8px",
      formBorderRadius: "8px",
      badgeBorderRadius: "9999px",
      overlayBorderRadius: "12px",
      colorPrimary: tokens.primary,
      colorBackground: tokens.card,
      colorText: tokens.foreground,
      colorSecondaryText: tokens["muted-foreground"],
      colorBorder: tokens.input,
      colorDanger: tokens.destructive,
      offsetBackgroundColor: tokens.background,
      formBackgroundColor: tokens.card,
      formHighlightColorBorder: tokens.ring,
      formAccentColor: tokens.primary,
      formPlaceholderTextColor: tokens["muted-foreground"],
      actionPrimaryColorText: tokens.foreground,
      actionSecondaryColorText: tokens["muted-foreground"],
      buttonPrimaryColorBackground: tokens.primary,
      buttonPrimaryColorBorder: tokens.primary,
      buttonPrimaryColorText: tokens["primary-foreground"],
      buttonSecondaryColorBackground: tokens.card,
      buttonSecondaryColorBorder: tokens.input,
      buttonSecondaryColorText: tokens.foreground,
      buttonDangerColorBackground: tokens.destructive,
      buttonDangerColorBorder: tokens.destructive,
      buttonDangerColorText: tokens["primary-foreground"],
      badgeNeutralColorBackground: tokens.muted,
      badgeNeutralColorBorder: tokens.border,
      badgeNeutralColorText: tokens["soft-foreground"],
      badgeSuccessColorBackground: withAlpha(tokens.success, 0.12),
      badgeSuccessColorBorder: withAlpha(tokens.success, 0.24),
      badgeSuccessColorText: tokens.success,
      badgeWarningColorBackground: withAlpha(tokens.warning, 0.12),
      badgeWarningColorBorder: withAlpha(tokens.warning, 0.24),
      badgeWarningColorText: tokens.warning,
      badgeDangerColorBackground: withAlpha(tokens.destructive, 0.12),
      badgeDangerColorBorder: withAlpha(tokens.destructive, 0.24),
      badgeDangerColorText: tokens.destructive,
      overlayBackdropColor: "rgba(0, 0, 0, 0.4)",
    },
  };
}

// Computed colors keep the token's color space, such as lab(), so each one is
// read back as an sRGB pixel for Stripe and withAlpha.
function toRgb(context: CanvasRenderingContext2D | null, color: string) {
  if (!context) return color;
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(
    0,
    0,
    1,
    1,
  ).data;
  if (alpha === 255) return `rgb(${red}, ${green}, ${blue})`;
  return `rgba(${red}, ${green}, ${blue}, ${Number((alpha / 255).toFixed(2))})`;
}

export function readConnectTokens(root: HTMLElement): ConnectTokens {
  const probe = document.createElement("span");
  probe.style.display = "none";
  root.append(probe);
  const context = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  const tokens = {} as ConnectTokens;
  for (const name of tokenNames) {
    probe.style.color = `var(--${name})`;
    tokens[name] = toRgb(context, getComputedStyle(probe).color);
  }
  probe.remove();
  return tokens;
}
