export const timeZoneCookie = "tz";

const dayMs = 24 * 60 * 60 * 1000;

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

function getTimeZoneOffset(time: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(time));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);

  const wallTime = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return wallTime - Math.floor(time / 1000) * 1000;
}

export function getDayStart(utcMidnight: number, timeZone: string) {
  const guess = utcMidnight - getTimeZoneOffset(utcMidnight, timeZone);
  const start = utcMidnight - getTimeZoneOffset(guess, timeZone);
  return start + getTimeZoneOffset(start, timeZone) < utcMidnight
    ? utcMidnight - getTimeZoneOffset(utcMidnight, timeZone)
    : start;
}

export function getNextDayStart(utcMidnight: number, timeZone: string) {
  return getDayStart(utcMidnight + dayMs, timeZone);
}
