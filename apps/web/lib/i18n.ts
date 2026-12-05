import { createTranslator } from "use-intl/core";

import type { Locale } from "@/lib/locales";

import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

const messages = { ar, en, es } satisfies Record<Locale, typeof en>;

export function getTranslator(locale: Locale) {
  return createTranslator({ locale, messages: messages[locale] });
}
