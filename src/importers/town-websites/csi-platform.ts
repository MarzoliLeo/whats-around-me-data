import type { HTMLElement } from "node-html-parser";

import type { WrittenPlace } from "../../places/town-place";
import type { EventCard, EventPage } from "../../town-pages/event-page";
import { admissionIn, checkIsList, textOf, type TownWebsitePlatform } from "./town-website-platform";

/** The websites made by CSI Piemonte (Drupal): Torino, Novara, Asti and other cities. */
export class CsiPlatform implements TownWebsitePlatform {
  readonly pagedList = true;
  readonly cardHasOnlyFirstDay = false;

  readList(page: HTMLElement): EventCard[] {
    const cards = page.querySelectorAll(".node--type-evento").flatMap((card) => {
      const link = card.querySelector("h3 a");
      const [url, title, when] = [link?.getAttribute("href"), textOf(link), this.whenOf(card)];
      return url && title && when ? [{ url, title, when, kind: textOf(card.querySelector(".field--name-field-tipo-evento div")) }] : [];
    });
    return checkIsList(page, cards);
  }

  readEvent(page: HTMLElement): EventPage {
    const when = this.whenOf(page) ?? "";
    return {
      place: this.placeOf(page),
      startTime: when.match(/\b(?:dalle|alle|ore) (\d{2}:\d{2})/)?.[1] ?? null,
      endTime: when.match(/\bdalle .*? alle (\d{2}:\d{2})/)?.[1] ?? null,
      admission: admissionIn(page.querySelector(".field--name-field-costi")),
    };
  }

  /** "18 Maggio 2027 dalle 09:30 alle 20:00"; several dates are put one after the other. */
  private whenOf(element: HTMLElement): string | null {
    const dates = element.querySelector(".field--name-field-quando")?.querySelectorAll("div") ?? [];
    return dates.map((date) => (date.querySelector("div") ? null : textOf(date))).filter(Boolean).join(", ") || null;
  }

  private placeOf(page: HTMLElement): WrittenPlace | null {
    const card = page.querySelector(".view-luoghi-evento .card-body");
    const venueName = textOf(card?.querySelector("h3"));
    const address = textOf(card?.querySelector(".address-line1"));
    if (!venueName && !address) return null;
    // The map's data are in a script of the page: "lat":45.0682,"lon":7.6925.
    const script = page.querySelectorAll("script").find((candidate) => candidate.textContent.includes('"lat":'))?.textContent ?? "";
    const [, latitude, longitude] = script.match(/"lat":(-?\d+\.\d+),"lon":(-?\d+\.\d+)/) ?? [];
    return { venueName, address, latitude: latitude ? Number(latitude) : null, longitude: longitude ? Number(longitude) : null };
  }
}
