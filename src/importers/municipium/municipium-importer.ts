import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { Municipality } from "./municipalities";
import type { MunicipiumClient } from "./municipium-client";
import { MunicipiumEventMapper, type PublishedEvent } from "./municipium-event-mapper";
import type { MunicipiumPermission } from "./municipium-permission";

/** The events of one municipality's website. The permission is checked first, every time. */
export class MunicipiumImporter implements Importer {
  readonly source: string;

  constructor(
    private readonly town: Municipality,
    private readonly permission: MunicipiumPermission,
    private readonly client: MunicipiumClient,
    private readonly mapper: MunicipiumEventMapper,
  ) {
    this.source = `municipium-${town.id}`;
  }

  async run(): Promise<ImportedEvent[]> {
    await this.permission.check(this.town.website);
    const cards = await this.client.listEvents(this.town.website);
    const published: PublishedEvent[] = [];
    for (const card of cards.filter(MunicipiumEventMapper.isWorthReading)) {
      const page = await this.client.readEvent(card.url);
      if (page) published.push({ card, page });
    }
    return this.mapper.toImportedEvents(this.town, published);
  }
}
