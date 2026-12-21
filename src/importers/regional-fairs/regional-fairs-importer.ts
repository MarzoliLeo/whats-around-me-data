import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import { EVEN_COMMERCIAL, type PublishedTerms, type WebsitePermission } from "../../permission/website-permission";
import type { FairEventMapper } from "./fair-event-mapper";
import type { FairsArchive } from "./fairs-archive";

const REGION_WEBSITE = "https://www.regione.emilia-romagna.it";

/** The legal notes linked at the foot of the register itself, read on 2026-12-18. */
export const REGION_TERMS: PublishedTerms = {
  pathToRead: "/note-legali",
  legalNotesPath: "/note-legali",
  wording: [/rilasciati sotto licenza Creative Commons Attribution 4\.0/i, EVEN_COMMERCIAL],
};

/**
 * The Region's register of street fairs. Its website (wwwservizi…) is closed to programs, so no program ever opens it:
 * a person saves the list from the browser and scripts/update-fairs.ts turns it into fairs.json, kept on Cloudflare R2
 * with the saved page (FairsArchive) and read here. Every night the licence is checked again first, on the Region's main
 * website, which is open to programs.
 */
export class RegionalFairsImporter implements Importer {
  /** After the other sources in alphabetical order: of two equally rich duplicates the app shows the first id. */
  readonly source = "regional-fairs";

  constructor(
    private readonly permission: WebsitePermission,
    private readonly archive: FairsArchive,
    private readonly mapper: FairEventMapper,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run(): Promise<ImportedEvent[]> {
    await this.permission.check(REGION_WEBSITE);
    return this.mapper.toImportedEvents(await this.archive.load(), this.now().toISOString().slice(0, 10));
  }
}
