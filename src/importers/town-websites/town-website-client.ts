import { parse, type HTMLElement } from "node-html-parser";

import { HttpError } from "../../http/http-error";
import type { TextFetcher } from "../../http/text-fetcher";
import { parsePeriods } from "../../text/italian-dates";
import type { EventCard, EventPage } from "../../town-pages/event-page";
import type { EventPageSource } from "../../town-pages/page-reader";
import type { TownWebsitePlatform } from "./town-website-platform";

/** Reads the events section of one municipality's website, whatever platform it runs on. */
export class TownWebsiteClient implements EventPageSource {
  /** Safety stop for the lists split in pages. */
  private static readonly MAX_PAGES = 30;

  constructor(
    private readonly http: TextFetcher,
    private readonly platform: TownWebsitePlatform,
  ) {}

  /** Every card, with its full address. A list split in pages is read until a page has only past events. */
  async listEvents(listUrl: string, today: string): Promise<EventCard[]> {
    const cards = new Map<string, EventCard>();
    const pages = this.platform.pagedList ? TownWebsiteClient.MAX_PAGES : 1;
    for (let page = 0; page < pages; page++) {
      const url = this.platform.pagedList ? `${listUrl}?page=${page}` : listUrl;
      const found = this.platform.readList(parseHtml(await this.http.get(url)));
      for (const card of found) {
        const address = new URL(card.url, listUrl).href;
        cards.set(`${address} ${card.when}`, { ...card, url: address });
      }
      if (!found.some(({ when }) => parsePeriods(when).some(({ lastDay }) => lastDay >= today))) break;
    }
    return [...cards.values()];
  }

  async readEvent(url: string): Promise<EventPage | null> {
    try {
      return this.platform.readEvent(parseHtml(await this.http.get(url)));
    } catch (error) {
      if (error instanceof HttpError && error.isGone) return null;
      throw error;
    }
  }
}

/** These pages carry up to a megabyte of icons and styles: without them reading is several times quicker. */
function parseHtml(html: string): HTMLElement {
  return parse(html.replace(/<(svg|style)\b[\s\S]*?<\/\1>/gi, ""));
}
