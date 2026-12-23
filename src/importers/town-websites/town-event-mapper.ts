import type { AdmissionKind, ImportedEvent } from "whats-around-me-event-contract";

import type { LocatedPlaces } from "../../places/locate-places";
import { placeInTown } from "../../places/town-place";
import { daysOf, parsePeriods, type DayPeriod } from "../../text/italian-dates";
import { readableTitle } from "../../text/readable-title";
import { slug } from "../../text/slug";
import { areKindsForVisitors, categoryOfTownEvent, isSeason, isTitleForVisitors } from "../../text/town-event-kind";
import type { EventCard, EventPage, PublishedEvent } from "../../town-pages/event-page";
import type { TownWebsite } from "./town-websites";

interface Occurrence extends PublishedEvent {
  periods: DayPeriod[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far back an event can have begun and still be worth opening, when its card does not say until when it lasts. */
const MAY_STILL_BE_ON_DAYS = 45;

/** Translates the events of one municipality into the shared contract. Pure: no I/O. */
export class TownEventMapper {
  /** Decided from the card alone, so the pages of the other events are not even opened. */
  static isWorthReading(card: EventCard, cardHasOnlyFirstDay: boolean, today: string): boolean {
    if (!isTitleForVisitors(card.title) || !areKindsForVisitors(kindsOf(card))) return false;
    const periods = parsePeriods(card.when);
    // No year on the card: only the page tells.
    if (periods.length === 0) return cardHasOnlyFirstDay;
    const from = cardHasOnlyFirstDay ? daysBefore(today, MAY_STILL_BE_ON_DAYS) : today;
    return periods.some(({ lastDay }) => lastDay >= from);
  }

  /** The same title in the same place is one event, also when every evening is published separately. */
  toImportedEvents(town: TownWebsite, published: PublishedEvent[], located: LocatedPlaces, today: string): ImportedEvent[] {
    const groups = new Map<string, Occurrence[]>();
    for (const { card, page } of published) {
      const category = categoryOfTownEvent(kindsOf(card), card.title);
      const written = page.period ? [page.period] : parsePeriods(card.when);
      const periods = written.filter((period) => period.lastDay >= today && !isSeason(period, category));
      if (periods.length === 0) continue;
      // From the website, not from the map: the id stays the same when the coordinates are found later.
      const id = [slug(card.title, 120), slug(page.place?.venueName ?? "", 60)].filter(Boolean).join("--");
      groups.set(id, [...(groups.get(id) ?? []), { card, page, periods }]);
    }
    return [...groups].map(([id, occurrences]) => this.toEvent(town, id, occurrences, located));
  }

  private toEvent(town: TownWebsite, sourceId: string, occurrences: Occurrence[], located: LocatedPlaces): ImportedEvent {
    const [next] = [...occurrences].sort((a, b) => a.periods[0].firstDay.localeCompare(b.periods[0].firstDay));
    const periods = occurrences.flatMap((occurrence) => occurrence.periods);
    const days = [...new Set(periods.flatMap(daysOf))].sort();
    const place = placeInTown(town, next.page.place, located);
    const admission = onlyOne<AdmissionKind>(occurrences.map(({ page }) => page.admission));
    return {
      sourceId,
      groupId: null,
      title: readableTitle(next.card.title).slice(0, 300),
      description: null,
      category: categoryOfTownEvent(kindsOf(next.card), next.card.title),
      firstDay: days[0],
      lastDay: days[days.length - 1],
      days: periods.length > 1 ? days : [],
      openingHours: periods.every(({ firstDay, lastDay }) => firstDay === lastDay) ? onlyOne(occurrences.map(({ page }) => hoursOf(page))) : null,
      venueName: place.venueName?.slice(0, 300) ?? null,
      address: place.address?.slice(0, 500) ?? null,
      latitude: place.latitude,
      longitude: place.longitude,
      edition: null,
      suggestedCompany: ["everyone"],
      image: null,
      admission: admission && { kind: admission, prices: null },
      url: next.card.url,
      translations: {},
    };
  }
}

function kindsOf(card: EventCard): string[] {
  return card.kind ? [card.kind] : [];
}

/** "17:00–19:00", or only the start; an hour of the night means nobody wrote the real one ("01:00–23:00"). */
function hoursOf({ startTime, endTime }: EventPage): string | null {
  if (!startTime || startTime < "05:00") return null;
  return endTime && endTime > startTime && endTime < "23:59" ? `${startTime}–${endTime}` : startTime;
}

/** The value when it is the same every time, otherwise null. */
function onlyOne<T>(values: (T | null)[]): T | null {
  return new Set(values).size === 1 ? values[0] : null;
}

function daysBefore(day: string, count: number): string {
  return new Date(Date.parse(day) - count * DAY_MS).toISOString().slice(0, 10);
}
