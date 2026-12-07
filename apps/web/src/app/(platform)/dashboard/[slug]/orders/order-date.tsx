"use client";

import { useSyncExternalStore } from "react";

import { formatOrderDate, formatOrderDateTime } from "@/lib/orders";

interface OrderDateProps {
  date: Date;
  now: Date;
  withTime?: boolean;
}

function subscribe() {
  return () => {};
}

function getTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function getServerTimeZone() {
  return "UTC";
}

export function OrderDate({ date, now, withTime = false }: OrderDateProps) {
  const timeZone = useSyncExternalStore(
    subscribe,
    getTimeZone,
    getServerTimeZone,
  );
  const format = withTime ? formatOrderDateTime : formatOrderDate;

  return (
    <time dateTime={date.toISOString()}>{format(date, now, timeZone)}</time>
  );
}
