import localFont from "next/font/local";

// A Latin subset of Mona Sans at one width and weight, renamed as its license asks.
export const fontLandingDisplay = localFont({
  src: "../fonts/landing-display/landing-display.woff2",
  weight: "620",
  variable: "--font-landing-display",
  declarations: [{ prop: "ascent-override", value: "95%" }],
});
