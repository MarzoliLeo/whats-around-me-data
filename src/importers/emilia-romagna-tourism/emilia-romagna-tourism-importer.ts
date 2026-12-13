import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { ErtEvent } from "./api-types";
import type { ErtClient } from "./ert-client";
import type { ErtEventMapper } from "./ert-event-mapper";

/**
 * Emilia-Romagna regional tourism board: fairs, food festivals, exhibitions, Christmas. Open data API, CC BY.
 * Reads the Italian feed (every event) and the English one (most of them, same ids) at the same time.
 */
export class EmiliaRomagnaTourismImporter implements Importer {
  readonly source = "emilia-romagna-tourism";

  constructor(
    private readonly client: ErtClient,
    private readonly mapper: ErtEventMapper,
  ) {}

  async run(): Promise<ImportedEvent[]> {
    const [events, english] = await Promise.all([this.client.fetchPublishedActiveEvents("it"), this.englishById()]);
    return events.flatMap((raw) => this.mapper.toImportedEvents(raw, english.get(raw.id)));
  }

  /** Without the English feed the events are still imported, in Italian only. */
  private async englishById(): Promise<Map<number, ErtEvent>> {
    try {
      const english = await this.client.fetchPublishedActiveEvents("en");
      return new Map(english.map((event) => [event.id, event]));
    } catch (error) {
      console.warn(`${this.source}: English feed unavailable, importing Italian only`, error);
      return new Map();
    }
  }
}
