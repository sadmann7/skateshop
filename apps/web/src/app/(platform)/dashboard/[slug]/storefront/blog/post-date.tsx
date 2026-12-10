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

export function formatPostDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

export function PostDate({ date }: { date: Date }) {
  const timeZone = useSyncExternalStore(
    subscribe,
    getTimeZone,
    getServerTimeZone,
  );

  return (
    <time dateTime={date.toISOString()}>{formatPostDate(date, timeZone)}</time>
  );
}
