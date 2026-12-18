import type { EventCategory, ImportedEvent } from "whats-around-me-event-contract";

import { daysOf, parsePeriod, type DayPeriod } from "./italian-dates";
import type { Municipality } from "./municipalities";
import type { EventCard, EventPage, EventPlace } from "./municipium-pages";

/** A card of the list together with its page. */
export interface PublishedEvent {
  card: EventCard;
  page: EventPage;
}

interface Occurrence extends PublishedEvent {
  period: DayPeriod;
  place: EventPlace;
}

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
  toImportedEvents(town: Municipality, published: PublishedEvent[]): ImportedEvent[] {
    const groups = new Map<string, Occurrence[]>();
    for (const { card, page } of published) {
      const period = parsePeriod(card.when);
      if (!period) continue;
      const place = this.placeIn(town, page.place);
      const id = [slug(card.title, 120), slug(place.venueName ?? "", 60)].filter(Boolean).join("--");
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
      url: next.card.url,
      translations: {},
    };
  }

  /** The published place; the town itself when it is missing or its coordinates are clearly wrong. */
  private placeIn(town: Municipality, place: EventPlace | null): EventPlace {
    const isNear = (value: number, centre: number) => Math.abs(value - centre) <= MunicipiumEventMapper.MAX_DEGREES_FROM_TOWN;
    if (place && isNear(place.latitude, town.latitude) && isNear(place.longitude, town.longitude)) return place;
    return { venueName: place?.venueName ?? null, address: town.name, latitude: town.latitude, longitude: town.longitude };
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

function slug(text: string, max: number): string {
  const ascii = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return ascii.replace(/[^a-z0-9]+/g, "-").slice(0, max).replace(/^-+|-+$/g, "");
}
