import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { WebsitePermission } from "../../permission/website-permission";
import type { Municipality } from "./municipalities";
import type { MunicipiumClient } from "./municipium-client";
import { MunicipiumEventMapper, type PublishedEvent } from "./municipium-event-mapper";
import type { Coordinates } from "../../places/known-places";
import type { KnownPlaces } from "../../places/known-places";
import type { PageReader } from "./page-reader";

/**
 * The events of one municipality's website. The permission is checked first, every time. Places written without a map
 * get the coordinates found by PlaceLocatorJob, from the night after they first appear.
 */
export class MunicipiumImporter implements Importer {
  readonly source: string;

  constructor(
    private readonly town: Municipality,
    private readonly permission: WebsitePermission,
    private readonly client: MunicipiumClient,
    private readonly pages: PageReader,
    private readonly mapper: MunicipiumEventMapper,
    private readonly places: KnownPlaces,
  ) {
    this.source = `municipium-${town.id}`;
  }

  async run(): Promise<ImportedEvent[]> {
    const mayOpen = await this.permission.check(this.town.website);
    const cards = await this.client.listEvents(this.town.website);
    const useful = cards.filter((card) => MunicipiumEventMapper.isWorthReading(card) && mayOpen(card.url));
    const published = await this.pages.read(this.source, useful);
    return this.mapper.toImportedEvents(this.town, published, await this.locate(published.map(({ page }) => page.place)));
  }

  /** The coordinates already found for places written without a map; the others are asked for (PlaceLocatorJob). */
  private async locate(places: PublishedEvent["page"]["place"][]) {
    const queries = new Map(places.flatMap((place) => {
      const query = MunicipiumEventMapper.queryFor(this.town, place);
      return query ? [[query.text, query] as const] : [];
    }));
    const located = new Map<string, Coordinates | null>();
    for (const [text, query] of queries) {
      const found = await this.places.find(query);
      if (found === undefined) await this.places.ask(query);
      else located.set(text, found);
    }
    return located;
  }
}
