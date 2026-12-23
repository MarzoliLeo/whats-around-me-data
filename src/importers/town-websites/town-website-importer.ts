import type { ImportedEvent } from "whats-around-me-event-contract";

import type { Importer } from "../../importer";
import { EVEN_COMMERCIAL, type PublishedTerms, type WebsitePermission } from "../../permission/website-permission";
import type { KnownPlaces } from "../../places/known-places";
import { locatePlaces } from "../../places/locate-places";
import { queryInTown } from "../../places/town-place";
import type { PageReader } from "../../town-pages/page-reader";
import { TownEventMapper } from "./town-event-mapper";
import type { TownWebsiteClient } from "./town-website-client";
import type { TownWebsitePlatform } from "./town-website-platform";
import type { TownWebsite } from "./town-websites";

/** Slower than one website needs: many of them share the same server, and ten are read at the same time. */
export const TOWN_WEBSITE_PAUSE_MS = 5_000;
/** Eight minutes of reading: an import has fifteen. A town with more new events finishes the night after. */
export const MAX_PAGES_OPENED = 100;

export function termsOf(town: TownWebsite): PublishedTerms {
  return {
    pathToRead: town.eventsPath,
    legalNotesPath: town.legalNotesPath,
    wording: [/rilasciati\s+con\s+l\s?icenza CC[- ]BY 4\.0/i, EVEN_COMMERCIAL],
  };
}

/** The events of one municipality's website. The permission is checked first, every time. */
export class TownWebsiteImporter implements Importer {
  readonly source: string;

  constructor(
    private readonly town: TownWebsite,
    private readonly permission: WebsitePermission,
    private readonly platform: TownWebsitePlatform,
    private readonly client: TownWebsiteClient,
    private readonly pages: PageReader,
    private readonly mapper: TownEventMapper,
    private readonly places: KnownPlaces,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.source = `town-${town.id}`;
  }

  async run(): Promise<ImportedEvent[]> {
    const today = this.now().toISOString().slice(0, 10);
    const mayOpen = await this.permission.check(this.town.website);
    const cards = await this.client.listEvents(this.town.website + this.town.eventsPath, today);
    const useful = cards.filter((card) => TownEventMapper.isWorthReading(card, this.platform.cardHasOnlyFirstDay, today) && mayOpen(card.url));
    const published = await this.pages.read(this.source, useful);
    const queries = published.flatMap(({ page }) => queryInTown(this.town, page.place) ?? []);
    return this.mapper.toImportedEvents(this.town, published, await locatePlaces(this.places, queries), today);
  }
}
