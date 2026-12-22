import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { PublishedTerms, WebsitePermission } from "../../permission/website-permission";
import type { HubEventMapper } from "./hub-event-mapper";
import type { OpenDataHubClient } from "./open-data-hub-client";

/** The documentation is where the Open Data Hub explains its licences. */
export const OPEN_DATA_HUB_WEBSITE = "https://docs.opendatahub.com";

/** Read on 2026-12-22. Every event also says its own licence: only those in CC0 are taken. */
export const OPEN_DATA_HUB_TERMS: PublishedTerms = {
  pathToRead: "/licensing",
  legalNotesPath: "/licensing",
  wording: [/CC0\s*:\s*The data is in the public domain and can be freely reused without restrictions/i],
};

/** Without a key the limit is 10 requests a second; an import makes about 12. */
export const OPEN_DATA_HUB_PAUSE_MS = 1_000;

/** The events the tourist offices of South Tyrol publish in the Open Data Hub. */
export class OpenDataHubImporter implements Importer {
  readonly source = "open-data-hub";

  constructor(
    private readonly permission: WebsitePermission,
    private readonly client: OpenDataHubClient,
    private readonly mapper: HubEventMapper,
  ) {}

  async run(): Promise<ImportedEvent[]> {
    await this.permission.check(OPEN_DATA_HUB_WEBSITE);
    const today = new Date().toISOString().slice(0, 10);
    const events = new Map<string, ImportedEvent>();
    for await (const page of this.client.pages(today)) {
      for (const published of page) {
        const event = this.mapper.toImportedEvent(published, today);
        if (event) events.set(event.sourceId, event);
      }
    }
    return [...events.values()];
  }
}
