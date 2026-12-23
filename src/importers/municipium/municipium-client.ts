import { HttpError } from "../../http/http-error";
import type { TextFetcher } from "../../http/text-fetcher";
import type { EventCard, EventPage } from "../../town-pages/event-page";
import { parseEventList, parseEventPage } from "./municipium-pages";

/** Reads the events section of one Municipium website. The site lists only current and future events. */
export class MunicipiumClient {
  /** A list page with fewer cards than this is the last one. */
  private static readonly CARDS_PER_PAGE = 15;
  /** Safety stop: 300 events are far more than any of these municipalities publishes. */
  private static readonly MAX_PAGES = 20;

  constructor(private readonly http: TextFetcher) {}

  async listEvents(website: string): Promise<EventCard[]> {
    const cards = new Map<string, EventCard>();
    for (let page = 1; page <= MunicipiumClient.MAX_PAGES; page++) {
      const found = parseEventList(await this.http.get(`${website}/it/eventi?page=${page}`));
      for (const card of found) cards.set(card.url, card);
      if (found.length < MunicipiumClient.CARDS_PER_PAGE) break;
    }
    return [...cards.values()];
  }

  /** Null when the event was taken down between reading the list and opening its page. */
  async readEvent(url: string): Promise<EventPage | null> {
    try {
      return parseEventPage(await this.http.get(url));
    } catch (error) {
      if (error instanceof HttpError && error.isGone) return null;
      throw error;
    }
  }
}
