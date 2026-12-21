import type { Admission, EventCategory, ImportedEvent } from "whats-around-me-event-contract";

import { slug } from "../../text/slug";
import { daysOf, parsePeriod, type DayPeriod } from "./italian-dates";
import type { Municipality } from "./municipalities";
import type { Coordinates, PlaceQuery } from "../../places/known-places";
import type { EventCard, EventPage, EventPlace } from "./municipium-pages";

/** A card of the list together with its page. */
export interface PublishedEvent {
  card: EventCard;
  page: EventPage;
}

/** Where an event goes on the map: always coordinates, exact or the town's centre. */
interface MappedPlace {
  venueName: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
}

interface Occurrence extends PublishedEvent {
  period: DayPeriod;
  place: MappedPlace;
}

/** Coordinates found for places written without a map, by the text of their query (KnownPlaces). */
export type LocatedPlaces = ReadonlyMap<string, Coordinates | null>;

/** Translates the events of one municipality into the shared contract. Pure: no I/O. */
export class MunicipiumEventMapper {
  /** The kinds of event of the national model for municipal websites, as Municipium writes them. */
  private static readonly CATEGORY_BY_KIND: Readonly<Record<string, EventCategory>> = {
    "Manifestazione musicale": "music",
    "Spettacolo teatrale": "theatre",
    "Spettacolo di danza": "theatre",
    "Proiezione cinematografica": "film",
    Mostra: "art",
    "Esposizione o Esposizione globale": "art",
    Mercatino: "fair",
    "Fiera o Salone": "fair",
    Sagra: "food-festival",
    Festival: "celebration",
    Sfilata: "celebration",
    Cerimonia: "celebration",
    "Celebrazione religiosa": "celebration",
    "Festa Patronale o dei santi": "celebration",
    "Gara o Torneo o Competizione": "sport",
    "Raduno sportivo": "sport",
  };

  /** Meetings and classes: a municipality publishes them as events, nobody looks for them on a free evening. */
  private static readonly EXCLUDED_KINDS: ReadonlySet<string> = new Set([
    "Convegno",
    "Corso",
    "Dibattito/dialogo pubblico",
    "Riunione esperti",
    "Seminario",
    "Tavola rotonda",
  ]);

  private static readonly CANCELLED = /\b(annullat|rinviat|sospes)[oaie]\b/i;
  /** An event further than this from the town has a wrong address. */
  private static readonly MAX_DEGREES_FROM_TOWN = 0.35;

  /** Decided from the card alone, so the pages of the other events are not even read. */
  static isWorthReading(card: EventCard): boolean {
    return (
      !MunicipiumEventMapper.CANCELLED.test(card.title) &&
      !(card.kind !== null && MunicipiumEventMapper.EXCLUDED_KINDS.has(card.kind)) &&
      parsePeriod(card.when) !== null
    );
  }

  /**
   * The same title in the same place is one event, even when the municipality lists every evening separately: its
   * days are put together. Different titles stay apart, also when they share the address of the page (a season of
   * plays does).
   */
  toImportedEvents(town: Municipality, published: PublishedEvent[], located: LocatedPlaces = new Map()): ImportedEvent[] {
    const groups = new Map<string, Occurrence[]>();
    for (const { card, page } of published) {
      const period = parsePeriod(card.when);
      if (!period) continue;
      const place = MunicipiumEventMapper.placeIn(town, page.place, located);
      // From the page, not from the map: the id stays the same when the coordinates are found later.
      const id = [slug(card.title, 120), slug(page.place?.venueName ?? "", 60)].filter(Boolean).join("--");
      groups.set(id, [...(groups.get(id) ?? []), { card, page, period, place }]);
    }
    return [...groups].map(([id, occurrences]) => this.toEvent(id, occurrences));
  }

  private toEvent(sourceId: string, occurrences: Occurrence[]): ImportedEvent {
    const sorted = [...occurrences].sort((a, b) => a.period.firstDay.localeCompare(b.period.firstDay));
    const [next] = sorted;
    const days = [...new Set(sorted.flatMap(({ period }) => daysOf(period)))].sort();
    return {
      sourceId,
      groupId: null,
      title: next.card.title.slice(0, 300),
      description: null,
      category: MunicipiumEventMapper.CATEGORY_BY_KIND[next.card.kind ?? ""] ?? "other",
      firstDay: days[0],
      lastDay: days[days.length - 1],
      days: sorted.length > 1 ? days : [],
      openingHours: openingHours(sorted),
      venueName: next.place.venueName?.slice(0, 300) ?? null,
      address: next.place.address?.slice(0, 500) ?? null,
      latitude: next.place.latitude,
      longitude: next.place.longitude,
      edition: null,
      suggestedCompany: ["everyone"],
      image: null,
      admission: admissionOf(sorted),
      url: next.card.url,
      translations: {},
    };
  }

  /**
   * The place to search on the map when the page writes it without one, or with coordinates far from the town:
   * "Piazza Guercino, Cento". Null when there is nothing written to search.
   */
  static queryFor(town: Municipality, place: EventPlace | null): PlaceQuery | null {
    if (!place || MunicipiumEventMapper.isInTown(town, place)) return null;
    const written = [place.venueName, place.address !== place.venueName ? place.address : null].filter(Boolean);
    if (written.length === 0) return null;
    return { text: [...written, town.name].join(", "), near: { latitude: town.latitude, longitude: town.longitude } };
  }

  /**
   * The published place with its coordinates; otherwise the coordinates found from its name; otherwise only the town:
   * then no venue is given, so the app says that distance and directions are approximate.
   */
  private static placeIn(town: Municipality, place: EventPlace | null, located: LocatedPlaces): MappedPlace {
    if (place && MunicipiumEventMapper.isInTown(town, place)) return place as MappedPlace;
    const query = MunicipiumEventMapper.queryFor(town, place);
    const found = query ? located.get(query.text) : null;
    if (place && found && MunicipiumEventMapper.isInTown(town, found)) {
      const address = place.address && place.address !== place.venueName ? `${place.address}, ${town.name}` : town.name;
      return { venueName: place.venueName ?? null, address, latitude: found.latitude, longitude: found.longitude };
    }
    return { venueName: null, address: town.name, latitude: town.latitude, longitude: town.longitude };
  }

  /** Coordinates given, and near the town: farther away the address is clearly wrong. */
  private static isInTown(town: Municipality, { latitude, longitude }: { latitude: number | null; longitude: number | null }): boolean {
    const near = (value: number | null, centre: number) => value !== null && Math.abs(value - centre) <= MunicipiumEventMapper.MAX_DEGREES_FROM_TOWN;
    return near(latitude, town.latitude) && near(longitude, town.longitude);
  }
}

/**
 * "17:00–19:00", only when every date is a single day with the same times. For an event of several weeks the website
 * gives the hour it opens on the first day and closes on the last one: not opening hours.
 */
function openingHours(occurrences: Occurrence[]): string | null {
  const hours = new Set(
    occurrences.map(({ page: { startTime, endTime }, period }) => {
      if (period.firstDay !== period.lastDay || !startTime || startTime === "00:00") return null;
      return endTime && endTime > startTime && endTime < "23:59" ? `${startTime}–${endTime}` : startTime;
    }),
  );
  return hours.size === 1 ? [...hours][0] : null;
}

/** Free or paid when every evening says the same; the municipality's own words are never taken. */
function admissionOf(occurrences: Occurrence[]): Admission | null {
  const [kind, ...others] = new Set(occurrences.map(({ page }) => page.admission));
  return kind && others.length === 0 ? { kind, prices: null } : null;
}
