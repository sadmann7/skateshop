import type { StorefrontStore } from "@skateshop/db/storefront";

import { render, toPlainText } from "@react-email/render";
import { randomUUID } from "node:crypto";

import type { Locale } from "@/lib/locales";

import { SignInCodeEmail } from "@/emails/sign-in-code-email";
import {
  formatEmailFrom,
  getEmailFromAddress,
  getEmailSender,
} from "@/lib/email";
import { getTranslator } from "@/lib/i18n";
import { getDirection } from "@/lib/locales";
import { getEmailAccent } from "@/lib/order-email-content";

export async function sendBuyerSignInCode(
  store: Pick<StorefrontStore, "name" | "accentColor">,
  locale: Locale,
  to: string,
  code: string,
) {
  const t = getTranslator(locale);
  const accent = getEmailAccent(store.accentColor);
  const subject = t("orderEmails.signInCode.subject", {
    code,
    store: store.name,
  });
  const html = await render(
    <SignInCodeEmail
      content={{
        locale,
        direction: getDirection(locale),
        preview: subject,
        storeName: store.name,
        accent: accent.background,
        accentForeground: accent.foreground,
        heading: t("orderEmails.signInCode.heading", { store: store.name }),
        intro: t("orderEmails.signInCode.intro"),
        code,
        footer: t("orderEmails.signInCode.footer", { store: store.name }),
      }}
    />,
  );
  await getEmailSender().send({
    from: formatEmailFrom(store.name, getEmailFromAddress()),
    to,
    subject,
    html,
    text: toPlainText(html),
    idempotencyKey: `buyer-sign-in-${randomUUID()}`,
  });
}
