"use client";

import { Field, FieldLabel } from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";

import type { StoreLanguage } from "@/lib/locales";

interface RateNameTranslationsProps {
  id: string;
  languages: StoreLanguage[];
  placeholder: string;
  values: Record<string, string>;
  onValueChange: (locale: string, value: string) => void;
}

export function RateNameTranslations({
  id,
  languages,
  placeholder,
  values,
  onValueChange,
}: RateNameTranslationsProps) {
  if (languages.length === 0) return null;

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
      {languages.map((language) => (
        <Field key={language.locale} className="sm:col-start-1">
          <FieldLabel htmlFor={`${id}-name-${language.locale}`}>
            Name in {language.label}
          </FieldLabel>
          <Input
            id={`${id}-name-${language.locale}`}
            name={`name-${language.locale}`}
            lang={language.locale}
            dir={language.direction}
            maxLength={60}
            placeholder={placeholder}
            value={values[language.locale] ?? ""}
            onChange={(event) =>
              onValueChange(language.locale, event.target.value)
            }
          />
        </Field>
      ))}
    </div>
  );
}
