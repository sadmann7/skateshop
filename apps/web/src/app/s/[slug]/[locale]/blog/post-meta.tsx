import { cn } from "@skateshop/ui/lib/utils";

import type { Translator } from "@/lib/i18n";

export function formatPostDate(date: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(date);
}

interface PostMetaProps {
  publishedAt: Date;
  authorName: string | null;
  locale: string;
  t: Translator;
  className?: string;
}

export function PostMeta({
  publishedAt,
  authorName,
  locale,
  t,
  className,
}: PostMetaProps) {
  return (
    <p
      className={cn(
        "s-ui flex flex-wrap items-center gap-x-2 text-[13px]/5 text-(--s-soft)",
        className,
      )}
    >
      <time dateTime={publishedAt.toISOString()}>
        {formatPostDate(publishedAt, locale)}
      </time>
      {authorName ? (
        <>
          <span aria-hidden="true">·</span>
          <span>{t("store.blogByAuthor", { author: authorName })}</span>
        </>
      ) : null}
    </p>
  );
}
