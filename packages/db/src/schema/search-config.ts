import { type SQLWrapper, sql } from "drizzle-orm";

const searchConfigs: Record<string, string> = {
  en: "english",
  es: "spanish",
  de: "german",
  ar: "arabic",
};

export function searchConfig(locale: SQLWrapper) {
  const cases = Object.entries(searchConfigs).map(
    ([code, config]) =>
      sql`when ${sql.raw(`'${code}'`)} then ${sql.raw(`'${config}'`)}::regconfig`,
  );
  return sql`(case ${locale} ${sql.join(cases, sql` `)} else 'simple'::regconfig end)`;
}
