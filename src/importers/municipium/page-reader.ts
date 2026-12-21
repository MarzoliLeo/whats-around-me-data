import { parsePeriod } from "../../text/italian-dates";
import type { MunicipiumClient } from "./municipium-client";
import type { PublishedEvent } from "./municipium-event-mapper";
import type { EventCard } from "./municipium-pages";
import type { PageStore, RememberedPage, RememberedPages } from "./page-store";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Gives every card its page, opening only the pages that could have changed: it is faster for us and far fewer
 * visits for the website. A page is opened when the event is new, when its card in the list changed, once a week
 * anyway, and every day when the event starts within three days, so people never find an old time or place.
 */
export class PageReader {
  private static readonly MAX_AGE_MS = 7 * DAY_MS;
  private static readonly ABOUT_TO_START_MS = 3 * DAY_MS;

  constructor(
    private readonly client: MunicipiumClient,
    private readonly store: PageStore,
    private readonly now: () => number = Date.now,
  ) {}

  async read(source: string, cards: EventCard[]): Promise<PublishedEvent[]> {
    const known = await this.store.load(source);
    const current: RememberedPages = {};
    for (const card of cards) {
      const remembered = known[card.url];
      if (remembered && this.isStillGood(remembered, card)) current[card.url] = remembered;
      else {
        const page = await this.client.readEvent(card.url);
        if (page) current[card.url] = { card, page, readAt: this.now() };
      }
    }
    await this.store.save(source, current);
    return Object.values(current).map(({ card, page }) => ({ card, page }));
  }

  private isStillGood({ card: before, readAt }: RememberedPage, card: EventCard): boolean {
    if (before.title !== card.title || before.when !== card.when || before.kind !== card.kind) return false;
    if (this.now() - readAt >= PageReader.MAX_AGE_MS) return false;
    const untilStart = Date.parse(parsePeriod(card.when)?.firstDay ?? "") - this.now();
    // Minus one day: an event of today started, for us, at midnight.
    return !(untilStart > -DAY_MS && untilStart <= PageReader.ABOUT_TO_START_MS);
  }
}
