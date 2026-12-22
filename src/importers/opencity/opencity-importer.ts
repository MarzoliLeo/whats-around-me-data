import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import { EVEN_COMMERCIAL, type PublishedTerms, type WebsitePermission } from "../../permission/website-permission";
import type { KnownPlaces } from "../../places/known-places";
import { locatePlaces } from "../../places/locate-places";
import { OpenCityClient } from "./opencity-client";
import { OpenCityEventMapper } from "./opencity-event-mapper";
import type { OpenCityTown } from "./opencity-towns";

/** The same on every website of opencity-towns.ts: the sentence was read on each of them on 2026-12-22. */
export const OPENCITY_TERMS: PublishedTerms = {
  pathToRead: OpenCityClient.SEARCH_PATH,
  legalNotesPath: "/Note-legali",
  wording: [/rilasciati con licenza CC[- ]BY 4\.0/i, EVEN_COMMERCIAL],
};

/**
 * The websites share one server, which refused 16 requests at once on 2026-12-22. The queue imports ten at a time, so
 * each one waits this long between its requests: all together, two a second at most.
 */
export const OPENCITY_PAUSE_MS = 5_000;

/** The events of one municipality's website. The permission is checked first, every time. */
export class OpenCityImporter implements Importer {
  readonly source: string;

  constructor(
    private readonly town: OpenCityTown,
    private readonly permission: WebsitePermission,
    private readonly client: OpenCityClient,
    private readonly mapper: OpenCityEventMapper,
    private readonly places: KnownPlaces,
  ) {
    this.source = `opencity-${town.id}`;
  }

  async run(): Promise<ImportedEvent[]> {
    await this.permission.check(this.town.website);
    const events = await this.client.listEvents(this.town.website);
    const today = new Date().toISOString().slice(0, 10);
    const located = await locatePlaces(this.places, OpenCityEventMapper.queriesFor(this.town, events, today));
    return this.mapper.toImportedEvents(this.town, events, located, today);
  }
}
