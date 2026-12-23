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
import { EVENTFROG_TERMS, EventfrogImporter, REST_OF_SWITZERLAND, TICINO, type EventfrogPart } from "./importers/eventfrog/eventfrog-importer";
import { LombardyFairMapper } from "./importers/lombardy-fairs/lombardy-fair-mapper";
import { LombardyFairsClient } from "./importers/lombardy-fairs/lombardy-fairs-client";
import { LOMBARDY_TERMS, LombardyFairsImporter } from "./importers/lombardy-fairs/lombardy-fairs-importer";
import { MUNICIPALITIES, type Municipality } from "./importers/municipium/municipalities";
import { MunicipiumClient } from "./importers/municipium/municipium-client";
import { MunicipiumEventMapper } from "./importers/municipium/municipium-event-mapper";
import { MunicipiumImporter } from "./importers/municipium/municipium-importer";
import { MUNICIPIUM_TERMS } from "./importers/municipium/municipium-permission";
import { PageReader } from "./town-pages/page-reader";
import type { PageStore } from "./town-pages/page-store";
import { HubEventMapper } from "./importers/open-data-hub/hub-event-mapper";
import { OpenDataHubClient } from "./importers/open-data-hub/open-data-hub-client";
import { OPEN_DATA_HUB_PAUSE_MS, OPEN_DATA_HUB_TERMS, OpenDataHubImporter } from "./importers/open-data-hub/open-data-hub-importer";
import { OpenCityClient } from "./importers/opencity/opencity-client";
import { OpenCityEventMapper } from "./importers/opencity/opencity-event-mapper";
import { OPENCITY_PAUSE_MS, OPENCITY_TERMS, OpenCityImporter } from "./importers/opencity/opencity-importer";
import { OPENCITY_TOWNS, type OpenCityTown } from "./importers/opencity/opencity-towns";
import { FairEventMapper } from "./importers/regional-fairs/fair-event-mapper";
import type { FairsArchive } from "./importers/regional-fairs/fairs-archive";
import { REGION_TERMS, RegionalFairsImporter } from "./importers/regional-fairs/regional-fairs-importer";
import towns from "./importers/regional-fairs/towns.json";
import { AgendaClient } from "./importers/ticino-agenda/agenda-client";
import { AgendaEventMapper } from "./importers/ticino-agenda/agenda-event-mapper";
import { AGENDA_PAUSE_MS, AGENDA_TERMS, TicinoAgendaImporter } from "./importers/ticino-agenda/ticino-agenda-importer";
import { TownEventMapper } from "./importers/town-websites/town-event-mapper";
import { TownWebsiteClient } from "./importers/town-websites/town-website-client";
import { MAX_PAGES_OPENED, termsOf, TOWN_WEBSITE_PAUSE_MS, TownWebsiteImporter } from "./importers/town-websites/town-website-importer";
import { PLATFORMS, TOWN_WEBSITES, type TownWebsite } from "./importers/town-websites/town-websites";
import { WebsitePermission, type PublishedTerms } from "./permission/website-permission";
import type { KnownPlaces } from "./places/known-places";

/** Recognisable to the sources, as public APIs ask. */
export const USER_AGENT = "whats-around-me-importers/1.0 (+https://whatsaroundme.app-factory.ch)";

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
    eventfrogImporter(TICINO, eventfrogKey),
    eventfrogImporter(REST_OF_SWITZERLAND, eventfrogKey),
    openDataImporter(LOMBARDY_TERMS, (permission, portal) => new LombardyFairsImporter(permission, new LombardyFairsClient(portal), new LombardyFairMapper())),
    new OpenDataHubImporter(
      new WebsitePermission(new PoliteTextFetcher(USER_AGENT), USER_AGENT, OPEN_DATA_HUB_TERMS),
      new OpenDataHubClient(new PoliteTextFetcher(USER_AGENT, OPEN_DATA_HUB_PAUSE_MS)),
      new HubEventMapper(),
    ),
    ...OPENCITY_TOWNS.map((town) => openCityImporter(town, places)),
    ...MUNICIPALITIES.map((town) => municipiumImporter(town, pages, places)),
    ...TOWN_WEBSITES.map((town) => townWebsiteImporter(town, pages, places)),
  ];
}

function eventfrogImporter(part: EventfrogPart, key: string): EventfrogImporter {
  return new EventfrogImporter(
    part,
    new WebsitePermission(new PoliteTextFetcher(USER_AGENT), USER_AGENT, EVENTFROG_TERMS),
    new EventfrogClient(new PoliteTextFetcher(USER_AGENT, part.pauseMs, key)),
    new EventfrogEventMapper(part.covers),
  );
}

/** The portal gives both the licence and the data: one fetcher, so its Crawl-delay counts for every request. */
function openDataImporter(terms: PublishedTerms, create: (permission: WebsitePermission, portal: PoliteTextFetcher) => Importer): Importer {
  const portal = new PoliteTextFetcher(USER_AGENT);
  return create(new WebsitePermission(portal, USER_AGENT, terms), portal);
}

function openCityImporter(town: OpenCityTown, places: KnownPlaces): OpenCityImporter {
  const http = new PoliteTextFetcher(USER_AGENT, OPENCITY_PAUSE_MS);
  const permission = new WebsitePermission(http, USER_AGENT, OPENCITY_TERMS);
  return new OpenCityImporter(town, permission, new OpenCityClient(http), new OpenCityEventMapper(), places);
}

/** One source per municipality: a website that fails or withdraws its permission does not stop the others. */
function municipiumImporter(town: Municipality, pages: PageStore, places: KnownPlaces): MunicipiumImporter {
  const http = new PoliteTextFetcher(USER_AGENT);
  const permission = new WebsitePermission(http, USER_AGENT, MUNICIPIUM_TERMS);
  const client = new MunicipiumClient(http);
  return new MunicipiumImporter(town, permission, client, new PageReader(client, pages), new MunicipiumEventMapper(), places);
}

function townWebsiteImporter(town: TownWebsite, pages: PageStore, places: KnownPlaces): TownWebsiteImporter {
  const http = new PoliteTextFetcher(USER_AGENT, TOWN_WEBSITE_PAUSE_MS);
  const platform = PLATFORMS[town.platform];
  const client = new TownWebsiteClient(http, platform);
  const reader = new PageReader(client, pages, Date.now, MAX_PAGES_OPENED);
  return new TownWebsiteImporter(town, new WebsitePermission(http, USER_AGENT, termsOf(town)), platform, client, reader, new TownEventMapper(), places);
}
