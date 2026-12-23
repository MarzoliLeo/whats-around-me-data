import type { HTMLElement } from "node-html-parser";

import type { WrittenPlace } from "../../places/town-place";
import type { EventCard, EventPage } from "../../town-pages/event-page";
import { admissionIn, checkIsList, coordinatesAfter, textOf, timelineHours, type TownWebsitePlatform } from "./town-website-platform";

/** Kibernetes, used mostly by towns of Veneto. */
export class KibernetesPlatform implements TownWebsitePlatform {
  readonly pagedList = false;
  readonly cardHasOnlyFirstDay = false;

  readList(page: HTMLElement): EventCard[] {
    const cards = page.querySelectorAll(".cmp-list-card-img").flatMap((card) => {
      const link = card.querySelector("h3 a");
      const [url, title] = [link?.getAttribute("href"), textOf(link)];
      // One label for the first day and one for the last: "13 novembre 2026", "30 dicembre 2026".
      const when = card.querySelectorAll(".card-calendar").map((label) => textOf(label)).join(" - ");
      return url && title && when ? [{ url, title, when, kind: textOf(card.querySelector(".category-top a")) }] : [];
    });
    return checkIsList(page, cards);
  }

  readEvent(page: HTMLElement): EventPage {
    return {
      place: this.placeOf(page),
      ...timelineHours(page),
      admission: admissionIn(page.querySelector("#_event_costo")),
    };
  }

  private placeOf(page: HTMLElement): WrittenPlace | null {
    const link = page.querySelectorAll('main a[href*="/luoghi/"], article a[href*="/luoghi/"]')[0];
    const card = link?.closest(".card-body");
    const venueName = textOf(link);
    const address = textOf(card?.querySelector("div.card-title"));
    if (!venueName && !address) return null;
    const map = page.querySelector('a[href*="google.com/maps/search"]')?.getAttribute("href") ?? "";
    return { venueName, address, ...coordinatesAfter(/query=/, map) };
  }
}
