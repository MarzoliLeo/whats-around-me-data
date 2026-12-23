const MONTHS = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DayPeriod {
  firstDay: string;
  lastDay: string;
}

/**
 * "Da 10 dicembre 2026 a 6 gennaio 2027", "18 dicembre 2026" or "09/01/2027 - 10/01/2027" → its first and last day;
 * null if it has no date. "dal 9 al 10 gennaio 2027" and "dal 28 dicembre al 3 gennaio 2027" are understood too.
 */
export function parsePeriod(text: string): DayPeriod | null {
  const days = [...withWholeDates(text).matchAll(/(\d{1,2})(?:[°º]?\s+([a-z]+)\s+|\/(\d{1,2})\/)(\d{4})/gi)].flatMap(([, day, name, number, year]) => {
    const index = name ? MONTHS.indexOf(name.toLowerCase()) : Number(number) - 1;
    return index < 0 || index > 11 ? [] : [`${year}-${String(index + 1).padStart(2, "0")}-${day.padStart(2, "0")}`];
  });
  const [firstDay, lastDay = firstDay] = days;
  return firstDay !== undefined && firstDay <= lastDay ? { firstDay, lastDay } : null;
}

/** Writes the month and the year a period gives only once: "dal 9 al 10 gennaio 2027" → "dal 9 gennaio 2027 al 10 gennaio 2027". */
function withWholeDates(text: string): string {
  return text.replace(/\bdal(?:l')? ?(\d{1,2})(?: ([a-z]+))? (al(?:l')? ?\d{1,2} ([a-z]+) (\d{4}))/gi, (whole, day, month, end, lastMonth, year) => {
    const [from, to] = [month ?? lastMonth, lastMonth].map((name: string) => MONTHS.indexOf(name.toLowerCase()));
    return from < 0 || to < 0 ? whole : `dal ${day} ${MONTHS[from]} ${from > to ? Number(year) - 1 : year} ${end}`;
  });
}

/** Several dates separated by commas: "04/01/2027, 01/02/2027" are two evenings, not a month. */
export function parsePeriods(text: string): DayPeriod[] {
  return text.split(/[,;]/).flatMap((part) => parsePeriod(part) ?? []);
}

/** Every day from the first to the last. */
export function daysOf({ firstDay, lastDay }: DayPeriod): string[] {
  const days: string[] = [];
  for (let time = Date.parse(firstDay); time <= Date.parse(lastDay); time += DAY_MS) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}
