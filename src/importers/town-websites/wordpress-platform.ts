import type { HTMLElement } from "node-html-parser";

import type { WrittenPlace } from "../../places/town-place";
import type { DayPeriod } from "../../text/italian-dates";
import type { EventCard, EventPage } from "../../town-pages/event-page";
import { admissionIn, checkIsList, coordinatesAfter, textOf, timelineHours, type TownWebsitePlatform } from "./town-website-platform";

/** "Design Comuni", the WordPress theme made for Italian municipalities. */
export class WordpressPlatform implements TownWebsitePlatform {
  readonly pagedList = false;
  readonly cardHasOnlyFirstDay = true;

  readList(page: HTMLElement): EventCard[] {
    const cards = page.querySelectorAll(".card-wrapper").flatMap((card) => {
      const link = card.querySelector("h3 a");
      const [url, title] = [link?.getAttribute("href"), textOf(link)];
      const period = textOf(card.querySelector(".font-serif"));
      // Without a date it is a card of something else, for example a place.
      if (!url || !title || !(period || card.querySelector(".card-calendar"))) return [];
      const top = card.querySelector(".category-top");
      // Only the newer versions of the theme write the year; without it the page decides.
      return [{ url, title, when: period ?? textOf(top?.querySelector("strong")) ?? "", kind: textOf(top?.querySelector("a, b")) }];
    });
    return checkIsList(page, cards);
  }

  readEvent(page: HTMLElement): EventPage {
    return {
      place: this.placeOf(page),
      ...timelineHours(page),
      admission: admissionIn(page.querySelector("#costi")),
      period: this.periodOf(page),
    };
  }

  /** The timeline has no year: the link "Aggiungi al calendario" has it ("dates=20270116T090000/20270116T180000"). */
  private periodOf(page: HTMLElement): DayPeriod | undefined {
    const link = page.querySelector('a[href*="calendar.google.com"]')?.getAttribute("href");
    const [firstDay, lastDay] = [...(link?.matchAll(/(20\d{2})(\d{2})(\d{2})T\d{6}/g) ?? [])].map(([, year, month, day]) => `${year}-${month}-${day}`);
    return firstDay && lastDay && firstDay <= lastDay ? { firstDay, lastDay } : undefined;
  }

  private placeOf(page: HTMLElement): WrittenPlace | null {
    const section = page.querySelector("#luogo");
    const venueName = textOf(section?.querySelector(".card-title"));
    const address = textOf(section?.querySelector(".card-text p"));
    if (!venueName && !address) return null;
    const map = page.querySelectorAll("script").find((script) => script.textContent.includes("L.marker("));
    return { venueName, address: address === "Ulteriori dettagli" ? null : address, ...coordinatesAfter(/L\.marker\(\[/, map?.textContent ?? "") };
  }
}
