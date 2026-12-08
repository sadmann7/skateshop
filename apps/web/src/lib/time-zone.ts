export { getDayStart, getNextDayStart } from "@skateshop/db/time-zone";

export const timeZoneCookie = "tz";

export function parseTimeZone(value: string | undefined) {
  if (!value) return "UTC";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: value,
    }).resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
}
