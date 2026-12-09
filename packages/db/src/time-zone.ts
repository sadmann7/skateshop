const dayMs = 24 * 60 * 60 * 1000;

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

/** Returns the instant a calendar day, given as its UTC midnight, starts in a time zone. */
export function getDayStart(utcMidnight: number, timeZone: string) {
  const guess = utcMidnight - getTimeZoneOffset(utcMidnight, timeZone);
  const start = utcMidnight - getTimeZoneOffset(guess, timeZone);
  return start + getTimeZoneOffset(start, timeZone) < utcMidnight
    ? utcMidnight - getTimeZoneOffset(utcMidnight, timeZone)
    : start;
}

/** Returns the instant the calendar day after the given one starts in a time zone. */
export function getNextDayStart(utcMidnight: number, timeZone: string) {
  return getDayStart(utcMidnight + dayMs, timeZone);
}

/** Returns the calendar day an instant falls on in a time zone, as that day's UTC midnight. */
export function getCalendarDay(date: Date, timeZone: string) {
  const time = date.getTime();
  const wallTime =
    Math.floor(time / 1000) * 1000 + getTimeZoneOffset(time, timeZone);
  return Math.floor(wallTime / dayMs) * dayMs;
}
