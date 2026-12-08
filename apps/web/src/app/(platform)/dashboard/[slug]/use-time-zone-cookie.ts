"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { timeZoneCookie } from "@/lib/time-zone";

export function useTimeZoneCookie(timeZone: string, dateParam?: string) {
  const router = useRouter();

  React.useEffect(() => {
    const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const cookieValue = document.cookie
      .split("; ")
      .find((cookie) => cookie.startsWith(`${timeZoneCookie}=`))
      ?.slice(timeZoneCookie.length + 1);
    // The server can resolve the same zone to an older alias, so the cookie is compared too.
    if (
      browserTimeZone === timeZone ||
      (cookieValue && decodeURIComponent(cookieValue) === browserTimeZone)
    ) {
      return;
    }
    document.cookie = `${timeZoneCookie}=${encodeURIComponent(browserTimeZone)}; path=/dashboard; max-age=31536000; samesite=lax`;
    if (
      dateParam === undefined ||
      new URLSearchParams(window.location.search).has(dateParam)
    ) {
      router.refresh();
    }
  }, [router, timeZone, dateParam]);
}
