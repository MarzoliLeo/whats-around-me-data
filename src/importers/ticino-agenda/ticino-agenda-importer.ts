import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { PublishedTerms, WebsitePermission } from "../../permission/website-permission";
import type { KnownPlaces } from "../../places/known-places";
import { locatePlaces } from "../../places/locate-places";
import type { AgendaClient } from "./agenda-client";
import { AgendaEventMapper } from "./agenda-event-mapper";
import type { AgendaEvent } from "./agenda-types";

const CANTON_WEBSITE = "https://www4.ti.ch";

/** The page that presents the agenda, read on 2026-12-21: "liberamente utilizzabili anche tramite API-webservice". */
export const AGENDA_TERMS: PublishedTerms = {
  pathToRead: "/decs/dcsu/uapcd/progetti-ed-eventi/agenda-culturale",
  legalNotesPath: "/decs/dcsu/uapcd/progetti-ed-eventi/agenda-culturale",
  wording: [/liberamente utilizzabili/i, /licenza\s+Creative Commons CC BY-SA 4\.0/i],
};

/** Between two requests to the API: about 330 a night, in less than three minutes. */
export const AGENDA_PAUSE_MS = 400;

/**
 * The cultural agenda of Canton Ticino: concerts, theatre, exhibitions, films, talks in Ticino and in Italian-speaking
 * Graubünden. Open API, CC BY-SA 4.0; the licence is checked again before every import.
 */
export class TicinoAgendaImporter implements Importer {
  readonly source = "ticino-cultural-agenda";

  constructor(
    private readonly permission: WebsitePermission,
    private readonly client: AgendaClient,
    private readonly mapper: AgendaEventMapper,
    private readonly places: KnownPlaces,
  ) {}

  async run(): Promise<ImportedEvent[]> {
    await this.permission.check(CANTON_WEBSITE);
    const events: AgendaEvent[] = [];
    for (const { id_evento: id } of (await this.client.listEvents()).filter(AgendaEventMapper.isWorthReading)) {
      const event = await this.client.readEvent(id);
      if (event) events.push(event);
    }
    const located = await locatePlaces(this.places, events.flatMap((event) => AgendaEventMapper.queryFor(event) ?? []));
    return events.flatMap((event) => this.mapper.toImportedEvent(event, located) ?? []);
  }
}
