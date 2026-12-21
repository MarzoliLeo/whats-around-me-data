import { daysOf, parsePeriod } from "../../text/italian-dates";
import type { AgendaAppointment } from "./agenda-types";

export interface AgendaSchedule {
  firstDay: string;
  lastDay: string;
  /** Empty for a single period with no breaks, as the contract asks. */
  days: string[];
  openingHours: string | null;
}

/** The days and the hours of an event from its appointments; null when no date can be read. */
export function scheduleOf(appointments: AgendaAppointment[]): AgendaSchedule | null {
  const read = appointments.flatMap((appointment) => {
    const period = parsePeriod([appointment.data_inizio, appointment.data_fine].filter(Boolean).join(" "));
    return period ? [{ appointment, period }] : [];
  });
  if (read.length === 0) return null;
  const days = [...new Set(read.flatMap(({ period }) => daysOf(period)))].sort();
  const oneLongPeriod = read.length === 1 && days.length > 1;
  return {
    firstDay: days[0],
    lastDay: days[days.length - 1],
    days: oneLongPeriod ? [] : days,
    // A period gives the hour it opens on the first day and closes on the last one: not opening hours.
    openingHours: read.some(({ period }) => period.firstDay !== period.lastDay)
      ? null
      : sameHoursEveryDay(read.map(({ appointment, period }) => ({ day: period.firstDay, hours: hoursOf(appointment) }))),
  };
}

/** "18:00, 20:30" when every day has the same times; null when they change or one is missing. */
function sameHoursEveryDay(times: { day: string; hours: string | null }[]): string | null {
  if (times.some(({ hours }) => hours === null)) return null;
  const byDay = new Map<string, Set<string>>();
  for (const { day, hours } of times) byDay.set(day, (byDay.get(day) ?? new Set()).add(hours!));
  const [first, ...others] = new Set([...byDay.values()].map((hours) => [...hours].sort().join(", ")));
  return others.length === 0 ? first : null;
}

function hoursOf({ ora_inizio: start, ora_fine: end }: AgendaAppointment): string | null {
  if (!start || start === "00:00") return null;
  return end && end !== start ? `${start}–${end}` : start;
}
