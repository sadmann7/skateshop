export const dayMs = 24 * 60 * 60 * 1000;

export function startOfUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function getLast30Days(now: Date) {
  const todayStart = startOfUtcDay(now);
  return {
    start: new Date(todayStart.getTime() - 29 * dayMs),
    end: new Date(todayStart.getTime() + dayMs),
  };
}
