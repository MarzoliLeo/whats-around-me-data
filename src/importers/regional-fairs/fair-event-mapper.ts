import type { EventCategory, ImportedEvent } from "whats-around-me-event-contract";

import { slug } from "../../text/slug";
import { readableTitle } from "../../text/readable-title";
import { fairUrl, type PublishedFair } from "./fairs-page";

export interface Town {
  name: string;
  latitude: number;
  longitude: number;
}

/** Towns by ISTAT code. */
export type Towns = Readonly<Record<string, Town>>;

/**
 * Translates the register of fairs into the shared contract. Pure: no I/O. The register gives neither end, times nor
 * place: they stay empty, and the app tells the person what is missing (its models/event-gaps.ts).
 */
export class FairEventMapper {
  /** In order: "Fiera di Carnevale" is a fair, "Carnevale dei Ragazzi" a celebration. */
  private static readonly CATEGORY_BY_WORD: ReadonlyArray<[RegExp, EventCategory]> = [
    [/\bsagra\b/i, "food-festival"],
    [/\b(fier\w*|mercat\w*|mostra)\b/i, "fair"],
    [/\b(carnevale|cranvel|fest\w*|notte|celebrazioni|natale)\b/i, "celebration"],
  ];

  constructor(private readonly towns: Towns) {}

  /**
   * The fairs not over yet. A fair listed several times with the same name is one event on several days. Its id comes
   * from year, town and title, so it stays the same while its days go by and when the list is saved again.
   */
  toImportedEvents(fairs: PublishedFair[], today: string): ImportedEvent[] {
    const groups = new Map<string, PublishedFair[]>();
    for (const fair of fairs) {
      const id = `${fair.year}-${fair.town}-${slug(readableTitle(fair.title), 120)}`;
      groups.set(id, [...(groups.get(id) ?? []), fair]);
    }
    return [...groups].map(([id, group]) => this.toEvent(id, group)).filter((event) => event.lastDay >= today);
  }

  private toEvent(sourceId: string, group: PublishedFair[]): ImportedEvent {
    const [next] = group;
    const town = this.towns[next.town];
    if (!town) throw new Error(`No coordinates for the town with ISTAT code ${next.town}`);
    const days = [...new Set(group.map((fair) => fair.startDay))].sort();
    const title = readableTitle(next.title);
    return {
      sourceId,
      groupId: null,
      title,
      description: null,
      category: FairEventMapper.CATEGORY_BY_WORD.find(([word]) => word.test(title))?.[1] ?? "fair",
      firstDay: days[0],
      lastDay: days[days.length - 1],
      days: days.length > 1 ? days : [],
      openingHours: null,
      venueName: null,
      address: town.name,
      latitude: town.latitude,
      longitude: town.longitude,
      edition: null,
      suggestedCompany: ["everyone"],
      image: null,
      url: fairUrl(next),
      translations: {},
    };
  }
}
