import type { EventCategory } from "whats-around-me-event-contract";

import { categoryByTitle } from "./category-by-title";
import { daysOf, type DayPeriod } from "./italian-dates";

/** By the words of the national model for municipal websites, which every town writes a little differently. */
const CATEGORY_BY_KIND: ReadonlyArray<[RegExp, EventCategory]> = [
  [/cinema/i, "film"],
  [/teatr|danza/i, "theatre"],
  [/musica|concerto/i, "music"],
  [/mostr[ae]/i, "art"],
  [/fiera|mercat/i, "fair"],
  [/\bsagra\b/i, "food-festival"],
  [/sportiv|\bgara\b/i, "sport"],
  [/festival|patronale|cerimonia|religios|sfilata/i, "celebration"],
];

/** Meetings and classes: a municipality publishes them as events, nobody looks for them on a free evening. */
const EXCLUDED_KIND =
  /affari|istituzional|\bcors[oi]\b|formazione|politic|convegno|conferenza stampa|dibattito|informativa|riunione|seminario|webinar|esperti|scuola|\bsedut[ae]\b/i;
const EXCLUDED_TITLE =
  /^cors[oi]\b|consiglio (comunale|del municipio)|\bsportello\b|\bwebinar\b|incontro informativo|assemblea pubblica|\b(annullat|rinviat|sospes)[oaie]\b/i;

/**
 * A single period longer than this is a season ("from October to May"): the website does not say on which days it
 * really takes place.
 */
const MAX_DAYS = 45;

export function isTitleForVisitors(title: string): boolean {
  return !EXCLUDED_TITLE.test(title);
}

/** An event without a kind is kept: nothing says it is a meeting. */
export function areKindsForVisitors(kinds: string[]): boolean {
  return kinds.length === 0 || !kinds.every((kind) => EXCLUDED_KIND.test(kind));
}

/** Most events are only "Evento culturale": then the title says more. */
export function categoryOfTownEvent(kinds: string[], title: string): EventCategory {
  const byKind = kinds.flatMap((kind) => CATEGORY_BY_KIND.find(([word]) => word.test(kind))?.[1] ?? []);
  return byKind[0] ?? categoryByTitle(title) ?? "other";
}

/** An exhibition is open all the time, however long. */
export function isSeason(period: DayPeriod, category: EventCategory): boolean {
  return category !== "art" && daysOf(period).length > MAX_DAYS;
}
