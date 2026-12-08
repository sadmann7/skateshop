"use client";

import { useSyncExternalStore } from "react";

function subscribe() {
  return () => {};
}

function getTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function getServerTimeZone() {
  return "UTC";
}

export function PackingSlipDate({
  date,
  locale,
}: {
  date: Date;
  locale: string;
}) {
  const timeZone = useSyncExternalStore(
    subscribe,
    getTimeZone,
    getServerTimeZone,
  );
  return (
    <time dateTime={date.toISOString()}>
      {new Intl.DateTimeFormat(locale, {
        dateStyle: "long",
        timeZone,
      }).format(date)}
    </time>
  );
}
