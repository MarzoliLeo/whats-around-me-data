import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { PublishedTerms, WebsitePermission } from "../../permission/website-permission";
import type { LombardyFairMapper } from "./lombardy-fair-mapper";
import { LombardyFairsClient } from "./lombardy-fairs-client";

/** The dataset's own record, read on 2026-12-22: CC0, free for any use. */
export const LOMBARDY_TERMS: PublishedTerms = {
  pathToRead: `/resource/${LombardyFairsClient.DATASET}.json`,
  legalNotesPath: `/api/views/${LombardyFairsClient.DATASET}.json`,
  wording: [/creativecommons\.org\/publicdomain\/zero\/1\.0/i],
};

/**
 * The street fairs and village festivals of Lombardy, sent by the towns to the Region every week. Open data (CC0);
 * the licence is checked again before every import.
 */
export class LombardyFairsImporter implements Importer {
  readonly source = "lombardy-fairs";

  constructor(
    private readonly permission: WebsitePermission,
    private readonly client: LombardyFairsClient,
    private readonly mapper: LombardyFairMapper,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run(): Promise<ImportedEvent[]> {
    await this.permission.check(LombardyFairsClient.WEBSITE);
    return this.mapper.toImportedEvents(await this.client.list(this.now().toISOString().slice(0, 10)));
  }
}
