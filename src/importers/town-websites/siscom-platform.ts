import type { HTMLElement } from "node-html-parser";

import type { WrittenPlace } from "../../places/town-place";
import type { EventCard, EventPage } from "../../town-pages/event-page";
import { checkIsList, textOf, type TownWebsitePlatform } from "./town-website-platform";

/** Siscom, used by hundreds of small towns, most of them in Piedmont. It publishes no hours and no coordinates. */
export class SiscomPlatform implements TownWebsitePlatform {
  readonly pagedList = false;
  readonly cardHasOnlyFirstDay = false;

  readList(page: HTMLElement): EventCard[] {
    const cards = page.querySelectorAll(".DINAMICOROUTINDELMODULO").flatMap((box) => {
      const link = box.querySelectorAll("a").find((candidate) => candidate.querySelector(".card-title"));
      const [url, title, when] = [link?.getAttribute("href"), textOf(link), textOf(box.querySelector(".data"))];
      // "09/01/2027 - 10/01/2027", or the single evenings separated by commas.
      return url && title && when ? [{ url, title, when, kind: textOf(box.querySelector(".category-top a")) }] : [];
    });
    return checkIsList(page, cards);
  }

  readEvent(page: HTMLElement): EventPage {
    return { place: this.placeOf(page), startTime: null, endTime: null, admission: null };
  }

  private placeOf(page: HTMLElement): WrittenPlace | null {
    const card = page.querySelector("#Luogo")?.nextElementSibling;
    const venueName = textOf(card?.querySelector("a.card-title"));
    const written = card?.querySelectorAll(".card-text").map((text) => textOf(text) ?? "") ?? [];
    const address = written.find((text) => text.startsWith("Indirizzo:"))?.replace("Indirizzo:", "").trim() || null;
    return venueName || address ? { venueName, address, latitude: null, longitude: null } : null;
  }
}
