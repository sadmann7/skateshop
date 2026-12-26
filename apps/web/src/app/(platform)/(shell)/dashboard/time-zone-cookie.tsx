"use client";

import { useTimeZoneCookie } from "@/hooks/use-time-zone-cookie";

export function TimeZoneCookie({ timeZone }: { timeZone: string }) {
  useTimeZoneCookie(timeZone);
  return null;
}
