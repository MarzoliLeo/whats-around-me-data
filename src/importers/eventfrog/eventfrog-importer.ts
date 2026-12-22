import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { PublishedTerms, WebsitePermission } from "../../permission/website-permission";
import { TICINO_TOWNS } from "../../places/ticino-towns";
import type { EventfrogClient, EventSearch } from "./eventfrog-client";
import type { EventfrogEventMapper } from "./eventfrog-event-mapper";

const EVENTFROG_WEBSITE = "https://eventfrog.ch";

/**
 * The general terms, § 18 "Nutzung der API", read on 2026-12-21: the data may be shown on one's own website, as they
 * are, to announce the event, updated every day and never passed on to others.
 */
export const EVENTFROG_TERMS: PublishedTerms = {
  pathToRead: "/en/agb.html",
  legalNotesPath: "/en/agb.html",
  wording: [/auf seiner Webseite wiederzugeben/i, /ausschliesslich im Zusammenhang und zur Ankündigung des entsprechenden Events/i],
};

/** One of the parts of Switzerland, each a source of its own: the app compares the sources by area. */
export interface EventfrogPart {
  source: string;
  search: () => EventSearch;
  covers: (postcode: string) => boolean;
  /**
   * The limit is 30 requests a minute and 2000 a day for the whole account, and the parts can be imported at the same
   * time: their pauses together stay under it.
   */
  pauseMs: number;
}

const TICINO_POSTCODES: ReadonlySet<string> = new Set(TICINO_TOWNS.map((town) => town.postcode));

/** With Italian-speaking Graubünden: every kind of event, as far ahead as it is published. About 17 requests. */
export const TICINO: EventfrogPart = {
  source: "eventfrog",
  search: () => ({ area: { latitude: 46.3, longitude: 8.85, radiusKm: 60 } }),
  covers: (postcode) => TICINO_POSTCODES.has(postcode),
  pauseMs: 9_000,
};

/**
 * What people go out for, in the rest of Switzerland. Left out: dating (900), leisure (902, nearly all games to play on
 * the phone), guided visits and lectures (904), health (905), courses (910), science (919), politics (921), other (1204).
 */
const GOING_OUT: readonly number[] = [901, 903, 906, 907, 908, 909, 911, 912, 913, 914, 915, 916, 917, 918, 920, 922, 923, 924, 925];
/** As far as the app searches when nobody chooses the dates. */
const DAYS_AHEAD = 62;
const DAY_MS = 24 * 60 * 60 * 1000;

/** About 190 requests, in eight minutes: a run of the queue may last fifteen. */
export const REST_OF_SWITZERLAND: EventfrogPart = {
  source: "eventfrog-switzerland",
  search: () => ({ mainRubrics: GOING_OUT, until: daysFromNow(DAYS_AHEAD) }),
  covers: (postcode) => !TICINO_POSTCODES.has(postcode),
  pauseMs: 2_600,
};

/**
 * Eventfrog, where organisers publish parties, concerts, carnivals, sport and courses. API with a key; its terms are
 * checked again before every import.
 */
export class EventfrogImporter implements Importer {
  readonly source: string;

  constructor(
    private readonly part: EventfrogPart,
    private readonly permission: WebsitePermission,
    private readonly client: EventfrogClient,
    private readonly mapper: EventfrogEventMapper,
  ) {
    this.source = part.source;
  }

  async run(): Promise<ImportedEvent[]> {
    await this.permission.check(EVENTFROG_WEBSITE);
    return this.mapper.toImportedEvents(await this.client.read(this.part.search()));
  }
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
}
