// The list of active sources: adding a source = writing its importer in src/importers/ and adding it here.
// Every source also gets a row in docs/sources.md (licence, terms of use, rate limit).

import { FetchJsonFetcher } from "./http/json-fetcher";
import { PoliteTextFetcher } from "./http/text-fetcher";
import type { Importer } from "./importer";
import { EmiliaRomagnaTourismImporter } from "./importers/emilia-romagna-tourism/emilia-romagna-tourism-importer";
import { ErtClient } from "./importers/emilia-romagna-tourism/ert-client";
import { ErtEventMapper } from "./importers/emilia-romagna-tourism/ert-event-mapper";
import { MUNICIPALITIES, type Municipality } from "./importers/municipium/municipalities";
import { MunicipiumClient } from "./importers/municipium/municipium-client";
import { MunicipiumEventMapper } from "./importers/municipium/municipium-event-mapper";
import { MunicipiumImporter } from "./importers/municipium/municipium-importer";
import { MunicipiumPermission } from "./importers/municipium/municipium-permission";

/** Recognisable to the sources, as public APIs ask. */
const USER_AGENT = "whats-around-me-importers/1.0 (+https://whatsaroundme.app-factory.ch)";

export function createImporters(): Importer[] {
  const http = new FetchJsonFetcher(USER_AGENT);
  return [
    new EmiliaRomagnaTourismImporter(new ErtClient(http), new ErtEventMapper()),
    ...MUNICIPALITIES.map(municipiumImporter),
  ];
}

/** One source per municipality: a website that fails or withdraws its permission does not stop the others. */
function municipiumImporter(town: Municipality): MunicipiumImporter {
  const http = new PoliteTextFetcher(USER_AGENT);
  const permission = new MunicipiumPermission(http, USER_AGENT);
  return new MunicipiumImporter(town, permission, new MunicipiumClient(http), new MunicipiumEventMapper());
}
