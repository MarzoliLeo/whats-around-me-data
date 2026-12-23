import type { HTMLElement } from "node-html-parser";

import { readAdmission } from "../../text/italian-admission";
import type { EventCard, EventPage } from "../../town-pages/event-page";

/**
 * One of the products municipalities buy for their website (Strategy pattern): the same pages in every town, so one
 * class reads them all. Pure: no network. Only facts are taken, never texts or photos: the licence leaves out the
 * contents of third parties, and the pages do not say which ones they are.
 */
export interface TownWebsitePlatform {
  /** The list is split in pages, the furthest event first. Otherwise one page holds every event, past ones included. */
  readonly pagedList: boolean;
  /** The card gives only the first day: an event that already began may still be on, its page says until when. */
  readonly cardHasOnlyFirstDay: boolean;
  /** The cards of the list, with addresses as written. Throws when the page is not the list we know. */
  readList(page: HTMLElement): EventCard[];
  readEvent(page: HTMLElement): EventPage;
}

/** The text of an element on one line; null when it is missing or empty. */
export function textOf(element: HTMLElement | null | undefined): string | null {
  return element?.textContent.replace(/\s+/g, " ").trim() || null;
}

/**
 * Stops the import when a page without cards is not a list of events: the website changed. A town with no events, and
 * the page after the last one, still have "Eventi" in the title.
 */
export function checkIsList(page: HTMLElement, cards: EventCard[]): EventCard[] {
  if (cards.length === 0 && !/\beventi\b/i.test(page.querySelector("title")?.textContent ?? "")) {
    throw new Error("The list of events has an unknown layout");
  }
  return cards;
}

/** The hours in the timeline many platforms share: "09:00 - Inizio evento", "18:00 - Fine evento". */
export function timelineHours(page: HTMLElement): Pick<EventPage, "startTime" | "endTime"> {
  const steps = page.querySelectorAll(".point-list .card-title").map((step) => textOf(step) ?? "");
  const hourOf = (word: string) => steps.find((step) => step.includes(word))?.match(/\d{2}:\d{2}/)?.[0] ?? null;
  return { startTime: hourOf("Inizio"), endTime: hourOf("Fine") };
}

/** Free or paid, from the section about the cost without its heading. */
export function admissionIn(section: HTMLElement | null): EventPage["admission"] {
  const heading = textOf(section?.querySelector("h2, h4")) ?? "";
  return readAdmission(textOf(section)?.slice(heading.length).trim() ?? "");
}

/** Coordinates written as "45.0682, 7.6925" inside `text`, after `label`. */
export function coordinatesAfter(label: RegExp, text: string): { latitude: number | null; longitude: number | null } {
  const [, latitude, longitude] = text.match(new RegExp(`${label.source}\\s*(-?\\d+\\.\\d+)\\s*,\\s*(-?\\d+\\.\\d+)`)) ?? [];
  return { latitude: latitude ? Number(latitude) : null, longitude: longitude ? Number(longitude) : null };
}
