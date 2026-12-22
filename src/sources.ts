// The list of active sources: adding a source = writing its importer in src/importers/ and adding it here.
// Every source also gets a row in docs/sources.md (licence, terms of use, rate limit).

import { FetchJsonFetcher } from "./http/json-fetcher";
import { PoliteTextFetcher } from "./http/text-fetcher";
import type { Importer } from "./importer";
import { EmiliaRomagnaTourismImporter } from "./importers/emilia-romagna-tourism/emilia-romagna-tourism-importer";
import { ErtClient } from "./importers/emilia-romagna-tourism/ert-client";
import { ErtEventMapper } from "./importers/emilia-romagna-tourism/ert-event-mapper";
import { EventfrogClient } from "./importers/eventfrog/eventfrog-client";
import { EventfrogEventMapper } from "./importers/eventfrog/eventfrog-event-mapper";
import { EVENTFROG_PAUSE_MS, EVENTFROG_TERMS, EventfrogImporter } from "./importers/eventfrog/eventfrog-importer";
import { LombardyFairMapper } from "./importers/lombardy-fairs/lombardy-fair-mapper";
import { LombardyFairsClient } from "./importers/lombardy-fairs/lombardy-fairs-client";
import { LOMBARDY_TERMS, LombardyFairsImporter } from "./importers/lombardy-fairs/lombardy-fairs-importer";
import { MUNICIPALITIES, type Municipality } from "./importers/municipium/municipalities";
import { MunicipiumClient } from "./importers/municipium/municipium-client";
import { MunicipiumEventMapper } from "./importers/municipium/municipium-event-mapper";
import { MunicipiumImporter } from "./importers/municipium/municipium-importer";
import { MUNICIPIUM_TERMS } from "./importers/municipium/municipium-permission";
import { PageReader } from "./importers/municipium/page-reader";
import type { PageStore } from "./importers/municipium/page-store";
import { FairEventMapper } from "./importers/regional-fairs/fair-event-mapper";
import type { FairsArchive } from "./importers/regional-fairs/fairs-archive";
import { REGION_TERMS, RegionalFairsImporter } from "./importers/regional-fairs/regional-fairs-importer";
import towns from "./importers/regional-fairs/towns.json";
import { AgendaClient } from "./importers/ticino-agenda/agenda-client";
import { AgendaEventMapper } from "./importers/ticino-agenda/agenda-event-mapper";
import { AGENDA_PAUSE_MS, AGENDA_TERMS, TicinoAgendaImporter } from "./importers/ticino-agenda/ticino-agenda-importer";
import { WebsitePermission, type PublishedTerms } from "./permission/website-permission";
import type { KnownPlaces } from "./places/known-places";

/** Recognisable to the sources, as public APIs ask. */
export const USER_AGENT = "whats-around-me-importers/1.0 (+https://whatsaroundme.app-factory.ch)";

/**
 * Sources ready but not imported yet, by the beginning of their name. Lombardy waits for the new illustrative images
 * (Leo, 2026-12-22): to start it, empty this list.
 */
const ON_HOLD = ["lombardy-fairs", "municipium-lombardy-"];

/** The sources to import and to watch every night. */
export function activeSources(importers: Pick<Importer, "source">[]): string[] {
  return importers.map(({ source }) => source).filter((source) => !ON_HOLD.some((start) => source.startsWith(start)));
}

export function createImporters(pages: PageStore, fairs: FairsArchive, places: KnownPlaces, eventfrogKey: string): Importer[] {
  const http = new FetchJsonFetcher(USER_AGENT);
  return [
    new EmiliaRomagnaTourismImporter(new ErtClient(http), new ErtEventMapper()),
    new RegionalFairsImporter(new WebsitePermission(new PoliteTextFetcher(USER_AGENT), USER_AGENT, REGION_TERMS), fairs, new FairEventMapper(towns)),
    new TicinoAgendaImporter(
      new WebsitePermission(new PoliteTextFetcher(USER_AGENT), USER_AGENT, AGENDA_TERMS),
      new AgendaClient(new PoliteTextFetcher(USER_AGENT, AGENDA_PAUSE_MS)),
      new AgendaEventMapper(),
      places,
    ),
    new EventfrogImporter(
      new WebsitePermission(new PoliteTextFetcher(USER_AGENT), USER_AGENT, EVENTFROG_TERMS),
      new EventfrogClient(new PoliteTextFetcher(USER_AGENT, EVENTFROG_PAUSE_MS, eventfrogKey)),
      new EventfrogEventMapper(),
    ),
    openDataImporter(LOMBARDY_TERMS, (permission, portal) => new LombardyFairsImporter(permission, new LombardyFairsClient(portal), new LombardyFairMapper())),
    ...MUNICIPALITIES.map((town) => municipiumImporter(town, pages, places)),
  ];
}

/** The portal gives both the licence and the data: one fetcher, so its Crawl-delay counts for every request. */
function openDataImporter(terms: PublishedTerms, create: (permission: WebsitePermission, portal: PoliteTextFetcher) => Importer): Importer {
  const portal = new PoliteTextFetcher(USER_AGENT);
  return create(new WebsitePermission(portal, USER_AGENT, terms), portal);
}

/** One source per municipality: a website that fails or withdraws its permission does not stop the others. */
function municipiumImporter(town: Municipality, pages: PageStore, places: KnownPlaces): MunicipiumImporter {
  const http = new PoliteTextFetcher(USER_AGENT);
  const permission = new WebsitePermission(http, USER_AGENT, MUNICIPIUM_TERMS);
  const client = new MunicipiumClient(http);
  return new MunicipiumImporter(town, permission, client, new PageReader(client, pages), new MunicipiumEventMapper(), places);
}
