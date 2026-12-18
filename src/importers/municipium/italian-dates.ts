const MONTHS = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DayPeriod {
  firstDay: string;
  lastDay: string;
}

/** "Da 10 dicembre 2026 a 6 gennaio 2027" or "18 dicembre 2026" → its first and last day; null if it has no date. */
export function parsePeriod(text: string): DayPeriod | null {
  const days = [...text.matchAll(/(\d{1,2})[°º]?\s+([a-z]+)\s+(\d{4})/gi)].flatMap(([, day, month, year]) => {
    const index = MONTHS.indexOf(month.toLowerCase());
    return index < 0 ? [] : [`${year}-${String(index + 1).padStart(2, "0")}-${day.padStart(2, "0")}`];
  });
  const [firstDay, lastDay = firstDay] = days;
  return firstDay !== undefined && firstDay <= lastDay ? { firstDay, lastDay } : null;
}

/** Every day from the first to the last. */
export function daysOf({ firstDay, lastDay }: DayPeriod): string[] {
  const days: string[] = [];
  for (let time = Date.parse(firstDay); time <= Date.parse(lastDay); time += DAY_MS) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}
