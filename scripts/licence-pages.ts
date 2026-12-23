// The page where each source says what may be done with its data: the proof kept by `pnpm save:licences`.
// A new source needs its line here: tests/licence-pages.test.ts fails without it.

import { EVENTFROG_TERMS, REST_OF_SWITZERLAND, TICINO } from "../src/importers/eventfrog/eventfrog-importer";
import { LombardyFairsClient } from "../src/importers/lombardy-fairs/lombardy-fairs-client";
import { LOMBARDY_TERMS } from "../src/importers/lombardy-fairs/lombardy-fairs-importer";
import { MUNICIPALITIES } from "../src/importers/municipium/municipalities";
import { MUNICIPIUM_TERMS } from "../src/importers/municipium/municipium-permission";
import { OPEN_DATA_HUB_TERMS, OPEN_DATA_HUB_WEBSITE } from "../src/importers/open-data-hub/open-data-hub-importer";
import { OPENCITY_TERMS } from "../src/importers/opencity/opencity-importer";
import { OPENCITY_TOWNS } from "../src/importers/opencity/opencity-towns";
import { REGION_TERMS } from "../src/importers/regional-fairs/regional-fairs-importer";
import { termsOf } from "../src/importers/town-websites/town-website-importer";
import { TOWN_WEBSITES } from "../src/importers/town-websites/town-websites";
import { AGENDA_TERMS } from "../src/importers/ticino-agenda/ticino-agenda-importer";

export interface LicencePage {
  /** The source's name, as in src/sources.ts; for a service or a source not imported yet, a name of its own. */
  source: string;
  /** The row of the app's `source_licence` table this page proves (several pages can prove one licence). */
  licence: string;
  url: string;
  /** The words we rely on: every one must be in the page, otherwise the proof proves nothing. */
  wording: RegExp[];
}

export const LICENCE_PAGES: LicencePage[] = [
  {
    source: "emilia-romagna-tourism",
    licence: "emilia-romagna-tourism",
    url: "https://stage.emiliaromagnaturismo.it/it/open-data",
    wording: [/rilasciati in licenza\s+CC-BY/i, /per ogni scopo, personale o commerciale/i],
  },
  {
    // What the licence asks for: the wording of the credit, and to be told how the data are used.
    source: "emilia-romagna-tourism-legal-notes",
    licence: "emilia-romagna-tourism",
    url: "https://stage.emiliaromagnaturismo.it/it/note-legali",
    wording: [/rilasciati sotto licenza\s+CC-BY/i, /può avere fini commerciali/i],
  },
  { source: "regional-fairs", licence: "regional-fairs", url: `https://www.regione.emilia-romagna.it${REGION_TERMS.legalNotesPath}`, wording: REGION_TERMS.wording },
  { source: "ticino-cultural-agenda", licence: "ticino-cultural-agenda", url: `https://www4.ti.ch${AGENDA_TERMS.legalNotesPath}`, wording: AGENDA_TERMS.wording },
  { source: "lombardy-fairs", licence: "lombardy-fairs", url: `${LombardyFairsClient.WEBSITE}${LOMBARDY_TERMS.legalNotesPath}`, wording: LOMBARDY_TERMS.wording },
  ...[TICINO, REST_OF_SWITZERLAND].map(({ source }) => ({
    source,
    licence: "eventfrog",
    url: `https://eventfrog.ch${EVENTFROG_TERMS.legalNotesPath}`,
    wording: EVENTFROG_TERMS.wording,
  })),
  {
    // Who the API is offered to: event platforms too, not only organisers.
    source: "eventfrog-api-offer",
    licence: "eventfrog",
    url: "https://eventfrog.ch/de/uns/kooperationen/schnittstellen-iframe.html",
    wording: [/Perfekt für Stadtportale, Medienhäuser und Event-Plattformen/i],
  },
  { source: "open-data-hub", licence: "open-data-hub", url: `${OPEN_DATA_HUB_WEBSITE}${OPEN_DATA_HUB_TERMS.legalNotesPath}`, wording: OPEN_DATA_HUB_TERMS.wording },
  ...OPENCITY_TOWNS.map((town) => ({
    source: `opencity-${town.id}`,
    licence: "opencity",
    url: `${town.website}${OPENCITY_TERMS.legalNotesPath}`,
    wording: OPENCITY_TERMS.wording,
  })),
  ...MUNICIPALITIES.map((town) => ({
    source: `municipium-${town.id}`,
    licence: "municipium",
    url: `${town.website}${MUNICIPIUM_TERMS.legalNotesPath}`,
    wording: MUNICIPIUM_TERMS.wording,
  })),
  ...TOWN_WEBSITES.map((town) => ({
    source: `town-${town.id}`,
    licence: "town-websites",
    url: `${town.website}${town.legalNotesPath}`,
    wording: termsOf(town).wording,
  })),
  {
    source: "swisstopo",
    licence: "swisstopo",
    url: "https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices",
    wording: [/also used commercially/i, /reference to the source is mandatory/i],
  },
  {
    source: "istat",
    licence: "istat",
    url: "https://www.istat.it/note-legali/",
    wording: [/Creative Commons – Attribuzione – versione 4\.0/i, /per qualsiasi fine, anche commerciale/i],
  },
  // The Foundation's page: openstreetmap.org/copyright is closed to programs.
  { source: "openstreetmap", licence: "openstreetmap", url: "https://osmfoundation.org/wiki/Licence", wording: [/Open Database Licen[sc]e/i] },
  { source: "nominatim", licence: "openstreetmap", url: "https://operations.osmfoundation.org/policies/nominatim/", wording: [/maximum of 1 request per second/i] },
  // Read, not imported: its API has no events.
  { source: "myswitzerland", licence: "myswitzerland", url: "https://developer.myswitzerland.io/terms-and-conditions/", wording: [/CC-BY-SA/i, /used commercially/i] },
];
