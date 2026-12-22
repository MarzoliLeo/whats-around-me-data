import type { Admission, EventCategory, ImportedEvent } from "whats-around-me-event-contract";

import type { LocatedPlaces } from "../../places/locate-places";
import { placeInTown, queryInTown, type WrittenPlace } from "../../places/town-place";
import type { PlaceQuery } from "../../places/known-places";
import { categoryByTitle } from "../../text/category-by-title";
import { periodOf, type EventPeriod } from "../../text/event-schedule";
import { plainText } from "../../text/html-text";
import { readAdmission } from "../../text/italian-admission";
import { daysOf } from "../../text/italian-dates";
import { slug } from "../../text/slug";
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
  /** By the words of the national model for municipal websites, which every town writes a little differently. */
  private static readonly CATEGORY_BY_KIND: ReadonlyArray<[RegExp, EventCategory]> = [
    [/cinemat/i, "film"],
    [/teatr|danza/i, "theatre"],
    [/musica/i, "music"],
    [/mostr[ae]/i, "art"],
    [/fiera|mercat/i, "fair"],
    [/sportiv|\bgara\b/i, "sport"],
    [/festival|patronale|cerimonia|religios/i, "celebration"],
  ];

  /** Meetings and classes: a municipality publishes them as events, nobody looks for them on a free evening. */
  private static readonly EXCLUDED_KIND = /affari|\bcors[oi]\b|formazione|politic|convegno|dibattito|informativa|riunione|esperti|scuola/i;
  private static readonly EXCLUDED_TITLE = /^cors[oi]\b|consiglio comunale|\b(annullat|rinviat|sospes)[oaie]\b/i;

  /**
   * A single period longer than this is a season ("from October to May"): the website does not say on which days it
   * really takes place. An exhibition is open all the time.
   */
  private static readonly MAX_DAYS = 45;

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
      if (!event || !title || OpenCityEventMapper.EXCLUDED_TITLE.test(title)) return [];
      const kinds = kindsOf(event);
      if (kinds.length > 0 && kinds.every((kind) => OpenCityEventMapper.EXCLUDED_KIND.test(kind))) return [];
      const isExhibition = OpenCityEventMapper.categoryOf(kinds, title) === "art";
      const periods = (event.time_interval?.events ?? [])
        .map(({ start, end }) => periodOf({ begin: start, end }))
        .filter((period) => period.lastDay >= today && (isExhibition || daysOf(period).length <= OpenCityEventMapper.MAX_DAYS));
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
      category: OpenCityEventMapper.categoryOf(first.kinds, first.title),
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

  /** Most events are only "Evento culturale": then the title says more. */
  private static categoryOf(kinds: string[], title: string): EventCategory {
    const byKind = kinds.flatMap((kind) => OpenCityEventMapper.CATEGORY_BY_KIND.find(([word]) => word.test(kind))?.[1] ?? []);
    return byKind[0] ?? categoryByTitle(title) ?? "other";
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
