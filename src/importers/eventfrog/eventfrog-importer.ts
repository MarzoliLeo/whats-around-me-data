import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { PublishedTerms, WebsitePermission } from "../../permission/website-permission";
import type { EventfrogClient, SearchArea } from "./eventfrog-client";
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

/** The limit is 30 requests a minute and 2000 a day; an import makes about 17. */
export const EVENTFROG_PAUSE_MS = 2_100;

/** Ticino and Italian-speaking Graubünden are all inside; the mapper leaves out the other cantons. */
const TICINO: SearchArea = { latitude: 46.3, longitude: 8.85, radiusKm: 60 };

/**
 * Eventfrog, where organisers publish parties, concerts, carnivals, sport and courses. API with a key; its terms are
 * checked again before every import.
 */
export class EventfrogImporter implements Importer {
  readonly source = "eventfrog";

  constructor(
    private readonly permission: WebsitePermission,
    private readonly client: EventfrogClient,
    private readonly mapper: EventfrogEventMapper,
  ) {}

  async run(): Promise<ImportedEvent[]> {
    await this.permission.check(EVENTFROG_WEBSITE);
    return this.mapper.toImportedEvents(await this.client.read(TICINO));
  }
}
