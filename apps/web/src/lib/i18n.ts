import { createTranslator } from "use-intl/core";

import type { Locale } from "@/lib/locales";

import ar from "@/messages/ar.json";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

export const messages = { ar, de, en, es } satisfies Record<Locale, typeof en>;

export function getTranslator(locale: Locale) {
  return createTranslator({ locale, messages: messages[locale] });
}

export type Translator = ReturnType<typeof getTranslator>;
