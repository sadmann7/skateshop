import type { StarterPolicyDraft } from "@skateshop/db/policies";
import type { StorePageKind } from "@skateshop/db/schema";

import { getTranslator } from "@/lib/i18n";
import { isLocale } from "@/lib/locales";
import { sanitizeRichText } from "@/lib/rich-text";
import { getSignedInUserEmail } from "@/lib/users";

export interface StarterPolicyOptions {
  locale: string;
  storeName: string;
  ownerEmail: string | null;
}

const sections = [1, 2, 3] as const;

export async function getOwnerEmail(userId: string) {
  try {
    return await getSignedInUserEmail(userId);
  } catch (error) {
    console.error("Could not read the owner's email for policy drafts", error);
    return null;
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function getStarterPolicyDrafts(
  kinds: readonly StorePageKind[],
  { locale, storeName, ownerEmail }: StarterPolicyOptions,
): StarterPolicyDraft[] {
  const t = getTranslator(isLocale(locale) ? locale : "en");
  const store = escapeHtml(storeName);
  const email = ownerEmail?.trim();
  const contact = email
    ? t.markup("policyDrafts.contactEmail", { email: escapeHtml(email) })
    : t.markup("policyDrafts.contactStore", {
        store,
        link: (chunks) => `<a href="/">${chunks}</a>`,
      });
  const notice = `<p><strong>${t.markup("policyDrafts.notice", { store })}</strong></p>`;

  return kinds.map((kind) => {
    const body = sections
      .map(
        (section) =>
          `<h2>${t.markup(`policyDrafts.${kind}.heading${section}`)}</h2><p>${t.markup(
            `policyDrafts.${kind}.body${section}`,
            { store, contact },
          )}</p>`,
      )
      .join("");
    return {
      kind,
      title: t(`policyDrafts.${kind}.title`),
      slug: t(`policyDrafts.${kind}.slug`),
      body: sanitizeRichText(`${notice}${body}`),
    };
  });
}
