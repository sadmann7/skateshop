import assert from "node:assert/strict";
import { test } from "node:test";

import { getConnectAppearance, withAlpha } from "./connect-appearance.ts";

test("withAlpha turns a resolved color into a translucent one", () => {
  assert.equal(withAlpha("rgb(26, 127, 55)", 0.12), "rgba(26, 127, 55, 0.12)");
  assert.equal(
    withAlpha("rgba(255, 255, 255, 0.08)", 0.24),
    "rgba(255, 255, 255, 0.24)",
  );
});

test("the Stripe appearance takes its colors from the platform tokens", () => {
  const tokens = {
    background: "rgb(10, 10, 10)",
    card: "rgb(17, 17, 17)",
    foreground: "rgb(237, 237, 237)",
    "muted-foreground": "rgb(143, 143, 143)",
    "soft-foreground": "rgb(189, 189, 189)",
    primary: "rgb(237, 237, 237)",
    "primary-foreground": "rgb(10, 10, 10)",
    secondary: "rgb(28, 28, 28)",
    muted: "rgb(28, 28, 28)",
    border: "rgba(255, 255, 255, 0.08)",
    input: "rgba(255, 255, 255, 0.14)",
    ring: "rgb(82, 174, 255)",
    destructive: "rgb(255, 97, 102)",
    success: "rgb(26, 127, 55)",
    warning: "rgb(163, 82, 0)",
  };
  const { variables } = getConnectAppearance(tokens);

  assert.equal(variables?.fontFamily, "Geist, system-ui, sans-serif");
  assert.equal(variables?.colorText, tokens.foreground);
  assert.equal(variables?.colorBackground, tokens.background);
  assert.equal(variables?.buttonPrimaryColorText, tokens["primary-foreground"]);
  assert.equal(
    variables?.badgeSuccessColorBackground,
    "rgba(26, 127, 55, 0.12)",
  );
});
