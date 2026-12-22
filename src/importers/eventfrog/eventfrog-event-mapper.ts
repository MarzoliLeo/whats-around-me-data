import type { Admission, EventCategory, ImportedEvent } from "whats-around-me-event-contract";

import { articleText, plainText } from "../../text/html-text";
import { daysOf } from "../../text/italian-dates";
import { slug } from "../../text/slug";
import { isAnyTimeOfTheDay, periodOf } from "../../text/event-schedule";
import type { EventfrogEvent, EventfrogLocation, EventfrogProgramme, EventfrogText } from "./eventfrog-types";

type MappedLocation = EventfrogLocation & { lat: number; lng: number };

interface Occurrence {
  event: EventfrogEvent;
  location: MappedLocation;
  title: string;
}

/**
 * Translates the events of Eventfrog into the shared contract. Pure: no I/O. Its terms (§ 18) want the contents
 * published as they are there: texts are never rewritten, only the HTML goes.
 */
export class EventfrogEventMapper {
  /** By main rubric; what is not here is "other": courses, guided visits, trips, health, politics. */
  private static readonly CATEGORY_BY_MAIN_RUBRIC: Readonly<Record<number, EventCategory>> = {
    901: "food-festival", // Eating and drinking
    903: "music", // Festivals: the others are in CATEGORY_BY_RUBRIC
    906: "family",
    907: "music",
    908: "music",
    909: "art",
    911: "fair", // Markets
    912: "fair", // Trade fairs
    913: "theatre", // Musicals and shows
    914: "music", // Parties
    915: "celebration", // Religion and holidays
    916: "sport",
    917: "theatre",
    918: "celebration", // Village and town festivals
    920: "celebration", // Carnival
    922: "theatre", // Comedy
    923: "theatre", // Dance
    924: "film",
  };

  private static readonly CATEGORY_BY_RUBRIC: Readonly<Record<number, EventCategory>> = {
    22: "celebration", // Art and culture festivals
    28: "theatre", // Theatre festivals
    29: "celebration", // Other festivals
    235: "food-festival", // Harvest festivals
    245: "food-festival", // Wine festivals
    1252: "other", // Literature festivals
  };

  /**
   * "Groups & Games" and "Escape Room & Adventure Games": lasting the whole day, they are treasure hunts to play on the
   * phone whenever one likes, published once for every day of the year (1100 of 1166 events on 2026-12-21).
   */
  private static readonly GAME_RUBRICS: ReadonlySet<number> = new Set([11, 1208]);

  /** `covers`: whether a place, by its postcode, belongs to this source. */
  constructor(private readonly covers: (postcode: string) => boolean) {}

  /** The same title in the same place is one event with several days: Eventfrog lists every evening separately. */
  toImportedEvents({ events, locations, rubrics }: EventfrogProgramme): ImportedEvent[] {
    const locationById = new Map(locations.map((location) => [location.id, location]));
    const mainRubricOf = new Map(rubrics.map(({ id, parentId }) => [id, parentId || id]));
    const groups = new Map<string, Occurrence[]>();
    for (const event of events) {
      const location = locationById.get(event.locationIds[0]);
      const title = plainText(textOf(event.title), 300);
      if (!title || !location || !isOnTheMap(location) || !this.covers(location.zip ?? "") || !EventfrogEventMapper.isAnEvent(event)) continue;
      // A title with no Latin letters has no slug: then the event keeps its own id.
      const id = `${slug(title, 120) || event.id}--${location.id}`;
      groups.set(id, [...(groups.get(id) ?? []), { event, location, title }]);
    }
    return [...groups].map(([id, occurrences]) => EventfrogEventMapper.toEvent(id, occurrences, mainRubricOf));
  }

  private static isAnEvent(event: EventfrogEvent): boolean {
    const isGame = EventfrogEventMapper.GAME_RUBRICS.has(event.rubricId) && isAnyTimeOfTheDay(event);
    return event.published && event.visible && !event.cancelled && !isGame;
  }

  private static toEvent(sourceId: string, occurrences: Occurrence[], mainRubricOf: ReadonlyMap<number, number>): ImportedEvent {
    const sorted = [...occurrences].sort((a, b) => a.event.begin.localeCompare(b.event.begin));
    const [{ event: next, location, title }] = sorted;
    const periods = sorted.map(({ event }) => periodOf(event));
    const days = [...new Set(periods.flatMap(daysOf))].sort();
    const category = EventfrogEventMapper.categoryOf(next.rubricId, mainRubricOf);
    return {
      sourceId,
      groupId: null,
      title,
      description: articleText(textOf(next.descriptionAsHTML) ?? textOf(next.shortDescription), 4000),
      category,
      firstDay: days[0],
      lastDay: days[days.length - 1],
      days: sorted.length > 1 ? days : [],
      openingHours: onlyOne(periods.map(({ hours }) => hours)),
      venueName: plainText(textOf(next.locationAlias) ?? textOf(location.title), 300),
      address: plainText(addressOf(location), 500),
      latitude: location.lat,
      longitude: location.lng,
      edition: null,
      suggestedCompany: category === "family" ? ["family"] : ["everyone"],
      // Eventfrog does not allow its pictures to be shown from its servers.
      image: null,
      admission: admissionOf(sorted.map(({ event }) => event)),
      url: next.url,
      translations: {},
    };
  }

  private static categoryOf(rubric: number, mainRubricOf: ReadonlyMap<number, number>): EventCategory {
    return EventfrogEventMapper.CATEGORY_BY_RUBRIC[rubric] ?? EventfrogEventMapper.CATEGORY_BY_MAIN_RUBRIC[mainRubricOf.get(rubric) ?? 0] ?? "other";
  }
}

function isOnTheMap(location: EventfrogLocation): location is MappedLocation {
  return location.lat !== undefined && location.lng !== undefined;
}

/** Nearly every text is in one language only; with more, English is the most understood. */
function textOf(text: EventfrogText | undefined): string | null {
  return text?.it || text?.en || text?.de || text?.fr || null;
}

/** Paid when even the cheapest ticket costs something. A cheapest ticket of 0 can be one of many: nothing is said. */
function admissionOf(events: EventfrogEvent[]): Admission | null {
  return events.every(({ lowestTicketPrice }) => (lowestTicketPrice ?? 0) > 0) ? { kind: "paid", prices: null } : null;
}

/** The value when it is the same every time, otherwise null. */
function onlyOne(values: (string | null)[]): string | null {
  return new Set(values).size === 1 ? values[0] : null;
}

/** Some addresses arrive with the word "null" where the street is missing ("8001, null"): only the known parts stay. */
function addressOf({ addressLine, city }: EventfrogLocation): string {
  const parts = (addressLine ?? "").split(",").map((part) => part.trim());
  return [...parts.filter((part) => part !== "" && part !== "null"), city].filter(Boolean).join(", ");
}
