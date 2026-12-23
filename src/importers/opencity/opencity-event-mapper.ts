import type { Admission, ImportedEvent } from "whats-around-me-event-contract";

import type { LocatedPlaces } from "../../places/locate-places";
import { placeInTown, queryInTown, type WrittenPlace } from "../../places/town-place";
import type { PlaceQuery } from "../../places/known-places";
import { periodOf, type EventPeriod } from "../../text/event-schedule";
import { plainText } from "../../text/html-text";
import { readAdmission } from "../../text/italian-admission";
import { daysOf } from "../../text/italian-dates";
import { slug } from "../../text/slug";
import { areKindsForVisitors, categoryOfTownEvent, isSeason, isTitleForVisitors } from "../../text/town-event-kind";
import type { OpenCityTown } from "./opencity-towns";
import { placeOf } from "./opencity-place";
import type { OpenCityEvent, OwnEvent, SharedEvent } from "./opencity-types";

/** An event worth showing, read but not on the map yet. */
interface ReadEvent {
  remoteId: string;
  title: string;
  kinds: string[];
  periods: EventPeriod[];
  place: WrittenPlace | null;
  admission: Admission["kind"] | null;
}

/**
 * Translates the events of one municipality into the shared contract. Pure: no I/O. Only facts are taken, never texts
 * or photos: the licence leaves out the contents of third parties, and the API does not say which ones they are.
 */
export class OpenCityEventMapper {
  /** The places to search on the map, for the next import. */
  static queriesFor(town: OpenCityTown, events: OpenCityEvent[], today: string): PlaceQuery[] {
    return OpenCityEventMapper.read(town, events, today).flatMap(({ place }) => queryInTown(town, place) ?? []);
  }

  /** The same title in the same place is one event, also when the municipality publishes every evening separately. */
  toImportedEvents(town: OpenCityTown, events: OpenCityEvent[], located: LocatedPlaces, today: string): ImportedEvent[] {
    const groups = new Map<string, ReadEvent[]>();
    for (const event of OpenCityEventMapper.read(town, events, today)) {
      // From the website, not from the map: the id stays the same when the coordinates are found later.
      const id = [slug(event.title, 120), slug(event.place?.venueName ?? "", 60)].filter(Boolean).join("--") || event.remoteId;
      groups.set(id, [...(groups.get(id) ?? []), event]);
    }
    return [...groups].map(([id, evenings]) => OpenCityEventMapper.toEvent(town, id, evenings, located));
  }

  private static read(town: OpenCityTown, events: OpenCityEvent[], today: string): ReadEvent[] {
    return events.flatMap(({ metadata, data }) => {
      const event = data["ita-IT"];
      const title = plainText(event?.event_title, 300);
      if (!event || !title || !isTitleForVisitors(title)) return [];
      const kinds = kindsOf(event);
      if (!areKindsForVisitors(kinds)) return [];
      const category = categoryOfTownEvent(kinds, title);
      const periods = (event.time_interval?.events ?? [])
        .map(({ start, end }) => periodOf({ begin: start, end }))
        .filter((period) => period.lastDay >= today && !isSeason(period, category));
      if (periods.length === 0) return [];
      return [{ remoteId: metadata.remoteId, title, kinds, periods, place: placeOf(town, event), admission: admissionOf(event) }];
    });
  }

  private static toEvent(town: OpenCityTown, sourceId: string, evenings: ReadEvent[], located: LocatedPlaces): ImportedEvent {
    const [first] = evenings;
    const periods = evenings.flatMap((evening) => evening.periods);
    const days = [...new Set(periods.flatMap(daysOf))].sort();
    const place = placeInTown(town, first.place, located);
    const admission = onlyOne(evenings.map((evening) => evening.admission));
    return {
      sourceId,
      groupId: null,
      title: first.title,
      description: null,
      category: categoryOfTownEvent(first.kinds, first.title),
      firstDay: days[0],
      lastDay: days[days.length - 1],
      days: periods.length > 1 ? days : [],
      openingHours: onlyOne(periods.map(({ hours }) => withoutInventedEnd(hours))),
      ...place,
      edition: null,
      suggestedCompany: ["everyone"],
      image: null,
      admission: admission && { kind: admission, prices: null },
      url: `${town.website}/openpa/object/${first.remoteId}`,
      translations: {},
    };
  }
}

function kindsOf(event: OwnEvent & SharedEvent): string[] {
  return event.virtual_has_public_event_typology?.map(({ name }) => name) ?? event.has_public_event_typology ?? [];
}

/** What is written about the cost decides; the "free" tick counts only when nothing is written. */
function admissionOf(event: OwnEvent & SharedEvent): Admission["kind"] | null {
  const cost = plainText(event.cost_notes, 2000);
  if (cost) return readAdmission(cost);
  return event.is_accessible_for_free === 1 ? "free" : null;
}

/** The form wants an end: who has none writes a minute later, or an odd one ("20:45–23:46"). Then only the start is given. */
function withoutInventedEnd(hours: string | null): string | null {
  if (!hours) return null;
  const [start, end] = hours.split("–");
  return end && end !== start && Number(end.slice(3)) % 5 === 0 ? hours : start;
}

/** The value when it is the same every time, otherwise null. */
function onlyOne<T>(values: (T | null)[]): T | null {
  return new Set(values).size === 1 ? values[0] : null;
}
