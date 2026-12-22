import { daysOf } from "../../text/italian-dates";
import type { LombardyFair } from "./lombardy-fairs-client";

/**
 * A longer period is a season ("Giovedì d'estate", "Mercatini di arte e cultura" from March to December) whose real
 * days the register does not give: showing it as open every day would be false.
 */
const LONGEST_PERIOD_DAYS = 45;

export interface FairSchedule {
  firstDay: string;
  lastDay: string;
  /** Empty for a single period, as the contract asks. */
  days: string[];
  openingHours: string | null;
}

export function isSeason(fair: LombardyFair): boolean {
  return daysOfLine(fair).length > LONGEST_PERIOD_DAYS;
}

/** The days of a fair listed once or on several lines. */
export function scheduleOf(lines: LombardyFair[]): FairSchedule {
  const days = [...new Set(lines.flatMap(daysOfLine))].sort();
  return { firstDay: days[0], lastDay: days[days.length - 1], days: lines.length > 1 && days.length > 1 ? days : [], openingHours: hoursOf(lines) };
}

const daysOfLine = ({ data_in: from, data_fine: to }: LombardyFair) => daysOf({ firstDay: from.slice(0, 10), lastDay: to.slice(0, 10) });

/**
 * "14:00–18:00", or "18:00" when only the start is known. Null when the days differ, and for a period of several
 * days: there the register gives the start of the first day and the end of the last one, not opening hours.
 */
function hoursOf(lines: LombardyFair[]): string | null {
  const [hours, ...others] = new Set(lines.map((line) => (line.data_in === line.data_fine ? hoursOfDay(line) : null)));
  return others.length === 0 ? hours : null;
}

function hoursOfDay({ ora_in: start, ora_fine: end }: LombardyFair): string | null {
  if (!start || start === "00:00") return null;
  return end && end !== "23:59" && end !== "00:00" && end !== start ? `${start}–${end}` : start;
}
