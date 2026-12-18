import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { WebsitePermission } from "../../permission/website-permission";
import type { Municipality } from "./municipalities";
import type { MunicipiumClient } from "./municipium-client";
import { MunicipiumEventMapper } from "./municipium-event-mapper";
import type { PageReader } from "./page-reader";

/** The events of one municipality's website. The permission is checked first, every time. */
export class MunicipiumImporter implements Importer {
  readonly source: string;

  constructor(
    private readonly town: Municipality,
    private readonly permission: WebsitePermission,
    private readonly client: MunicipiumClient,
    private readonly pages: PageReader,
    private readonly mapper: MunicipiumEventMapper,
  ) {
    this.source = `municipium-${town.id}`;
  }

  async run(): Promise<ImportedEvent[]> {
    const mayOpen = await this.permission.check(this.town.website);
    const cards = await this.client.listEvents(this.town.website);
    const useful = cards.filter((card) => MunicipiumEventMapper.isWorthReading(card) && mayOpen(card.url));
    return this.mapper.toImportedEvents(this.town, await this.pages.read(this.source, useful));
  }
}
