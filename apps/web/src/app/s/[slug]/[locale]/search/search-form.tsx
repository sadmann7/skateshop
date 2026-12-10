"use client";

import { SearchIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useTransition } from "react";

interface SearchFormProps {
  action: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  maxLength: number;
}

const typingDelay = 300;

function normalize(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function SearchForm(props: SearchFormProps) {
  return (
    <Suspense fallback={<SearchFormInner {...props} query="" />}>
      <SearchFormWithQuery {...props} />
    </Suspense>
  );
}

function SearchFormWithQuery(props: SearchFormProps) {
  const query = useSearchParams().get("q")?.trim() ?? "";
  return <SearchFormInner {...props} query={query} />;
}

function SearchFormInner({
  action,
  label,
  placeholder,
  submitLabel,
  maxLength,
  query,
}: SearchFormProps & { query: string }) {
  const router = useRouter();
  const [value, setValue] = useState(query);
  const [shownQuery, setShownQuery] = useState(query);
  const [typedQuery, setTypedQuery] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<number>(undefined);

  if (query !== shownQuery) {
    setShownQuery(query);
    setTypedQuery(null);
    if (query !== typedQuery) setValue(query);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function showResults(text: string) {
    window.clearTimeout(timer.current);
    const next = normalize(text);
    if (next === (typedQuery ?? query)) return;
    setTypedQuery(next === query ? null : next);
    const href = next
      ? `${action}?${new URLSearchParams({ q: next })}`
      : action;
    startTransition(() => router.replace(href, { scroll: false }));
  }

  return (
    <form
      role="search"
      action={action}
      aria-busy={isPending}
      onSubmit={(event) => {
        event.preventDefault();
        showResults(value);
      }}
      className="flex w-full max-w-180 items-center gap-2"
    >
      <div className="relative min-w-0 flex-1">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-(--s-soft)"
        />
        <input
          type="search"
          name="q"
          value={value}
          onChange={(event) => {
            const text = event.target.value;
            setValue(text);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(
              () => showResults(text),
              typingDelay,
            );
          }}
          aria-label={label}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          enterKeyHint="search"
          autoFocus={query === ""}
          className="h-11 w-full rounded-(--s-radius-button) border-0 bg-(--s-background) ps-9 pe-3 text-base/6 text-(--s-foreground) shadow-[inset_0_0_0_1px_var(--s-control-line)] transition-shadow outline-none placeholder:text-(--s-soft) focus-visible:shadow-[inset_0_0_0_1px_var(--s-foreground)] focus-visible:ring-2 focus-visible:ring-(--s-ring) md:text-[15px]/6"
        />
      </div>
      <button
        type="submit"
        className="inline-flex h-11 shrink-0 items-center rounded-(--s-radius-button) bg-(--s-foreground) px-4 text-sm/5 font-medium text-(--s-background) transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-background) focus-visible:outline-none"
      >
        {submitLabel}
      </button>
    </form>
  );
}
