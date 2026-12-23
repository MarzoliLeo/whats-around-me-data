import { parsePeriod } from "../text/italian-dates";
import type { EventCard, EventPage, PublishedEvent } from "./event-page";
import type { PageStore, RememberedPage, RememberedPages } from "./page-store";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Opens the page of one event. Null when it was taken down since the list was read. */
export interface EventPageSource {
  readEvent(url: string): Promise<EventPage | null>;
}

/**
 * Gives every card its page, opening only the pages that could have changed: it is faster for us and far fewer
 * visits for the website. A page is opened when the event is new, when its card in the list changed, once a week
 * anyway, and every day when the event starts within three days, so people never find an old time or place.
 */
export class PageReader {
  private static readonly MAX_AGE_MS = 7 * DAY_MS;
  private static readonly ABOUT_TO_START_MS = 3 * DAY_MS;

  constructor(
    private readonly client: EventPageSource,
    private readonly store: PageStore,
    private readonly now: () => number = Date.now,
    /** The most pages opened in one import: the others wait for the next night. */
    private readonly maxOpened: number = Number.POSITIVE_INFINITY,
  ) {}

  async read(source: string, cards: EventCard[]): Promise<PublishedEvent[]> {
    const known = await this.store.load(source);
    const current: RememberedPages = {};
    let opened = 0;
    for (const card of cards) {
      const remembered = known[card.url];
      if (remembered && this.isStillGood(remembered, card)) current[card.url] = remembered;
      else if (opened < this.maxOpened) {
        opened++;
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
