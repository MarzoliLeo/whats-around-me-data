import type { ErtEvent } from "./api-types";

const DAY = /^(\d{4})[-/](\d{2})[-/](\d{2})/;

/** "2026/10/01", "2026-10-01" or "2026-10-01 00:00:00" → "2026-10-01"; null if it is not a date. */
export function normaliseDay(value: string | null | undefined): string | null {
  const match = value ? DAY.exec(value.trim()) : null;
  if (!match) return null;
  const day = `${match[1]}-${match[2]}-${match[3]}`;
  return Number.isNaN(Date.parse(`${day}T00:00:00Z`)) ? null : day;
}

/**
 * The source writes some dates as "2026/10/01" instead of "2026-10-01" (seen on Bologna exhibitions, 2026-12-11).
 * Every date is brought to YYYY-MM-DD here, before anything compares or formats them; an event whose
 * first day cannot be read is dropped.
 */
export function withNormalisedDates(event: ErtEvent): ErtEvent | null {
  const from = normaliseDay(event.dates.from);
  if (!from) return null;
  const to = normaliseDay(event.dates.to) ?? from;
  const dates = event.dates.dates?.map(normaliseDay).filter((day): day is string => day !== null);
  return { ...event, dates: { from, to, ...(dates ? { dates } : {}) } };
}
