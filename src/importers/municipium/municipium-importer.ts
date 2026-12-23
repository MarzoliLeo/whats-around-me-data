import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import type { WebsitePermission } from "../../permission/website-permission";
import type { Municipality } from "./municipalities";
import type { MunicipiumClient } from "./municipium-client";
import { MunicipiumEventMapper } from "./municipium-event-mapper";
import type { KnownPlaces } from "../../places/known-places";
import { locatePlaces } from "../../places/locate-places";
import { queryInTown } from "../../places/town-place";
import type { PageReader } from "../../town-pages/page-reader";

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
    const queries = published.flatMap(({ page }) => queryInTown(this.town, page.place) ?? []);
    return this.mapper.toImportedEvents(this.town, published, await locatePlaces(this.places, queries));
  }
}
