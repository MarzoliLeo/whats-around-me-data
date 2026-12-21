import type { EventfrogEvent } from "./eventfrog-types";

/** The days of one event and, for a single day, its hours. Dates are read as written: already in local time. */
export interface EventfrogPeriod {
  firstDay: string;
  lastDay: string;
  hours: string | null;
}

const MIDNIGHT = "00:00";
/** A concert that ends at 2 in the morning belongs to the evening before. */
const END_OF_THE_NIGHT = "06:00";

export function periodOf({ begin, end }: Pick<EventfrogEvent, "begin" | "end">): EventfrogPeriod {
  const [firstDay, start] = [begin.slice(0, 10), begin.slice(11, 16)];
  if (!end) return { firstDay, lastDay: firstDay, hours: start === MIDNIGHT ? null : start };

  const [endDay, stop] = [end.slice(0, 10), end.slice(11, 16)];
  // From midnight to midnight nobody wrote the hours, only the days.
  const onlyDays = start === MIDNIGHT && stop === MIDNIGHT;
  const lastDay = endDay > firstDay && stop <= END_OF_THE_NIGHT && !onlyDays ? dayBefore(endDay) : endDay;
  const hours = lastDay === firstDay && start !== MIDNIGHT ? `${start}–${stop}` : null;
  return { firstDay, lastDay, hours };
}

/** The whole day, from 00:00 to 23:59: something to do whenever one likes. */
export function isAnyTimeOfTheDay({ begin, end }: Pick<EventfrogEvent, "begin" | "end">): boolean {
  return begin.slice(11, 16) === MIDNIGHT && end?.slice(0, 10) === begin.slice(0, 10) && end.slice(11, 16) === "23:59";
}

function dayBefore(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
