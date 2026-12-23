// Reads the pages of a Municipium website (the product many municipalities use for their site). Pure: no network.
// Only facts are taken: title, dates, kind, place. Never photos: the licence excludes contents of third parties, and
// the pages do not say whose the photos are.

import { parse, type HTMLElement } from "node-html-parser";

import type { WrittenPlace } from "../../places/town-place";
import { readAdmission } from "../../text/italian-admission";
import type { EventCard, EventPage } from "../../town-pages/event-page";

const NO_EVENTS = "non sono previsti eventi";

/** The cards of one page of the list. Throws when the page is not the list we know: the website changed. */
export function parseEventList(html: string): EventCard[] {
  const page = parse(html);
  const articles = page.querySelectorAll("article").filter((article) => article.querySelector('a[data-element="event-link"]'));
  const cards = articles.flatMap((article) => {
    const url = article.querySelector('a[data-element="event-link"]')?.getAttribute("href");
    const title = textOf(article.querySelector(".card-title"));
    const when = textOf(article.querySelector(".card-pretitle"));
    return url && title && when ? [{ url, title, when, kind: textOf(article.querySelector(".category")) }] : [];
  });
  if (cards.length === 0 && (articles.length > 0 || !isKnownEmptyList(page))) {
    throw new Error("The list of events has an unknown layout");
  }
  return cards;
}

/** The page after the last one has no cards and no message: it is recognised by its title. */
function isKnownEmptyList(page: HTMLElement): boolean {
  return page.textContent.includes(NO_EVENTS) || page.querySelector('[data-element="page-name"]') !== null;
}

export function parseEventPage(html: string): EventPage {
  const page = parse(html);
  const times = page.querySelectorAll(".point-list .card-title").map((element) => textOf(element) ?? "");
  return {
    place: parsePlace(page, html),
    startTime: times.find((time) => time.includes("Inizio"))?.match(/\d{2}:\d{2}/)?.[0] ?? null,
    endTime: times.find((time) => time.includes("Fine"))?.match(/\d{2}:\d{2}/)?.[0] ?? null,
    admission: readAdmission(textOf(page.querySelector("#costo")?.closest(".page-content")) ?? ""),
  };
}

/** Name and address are in the place card, the coordinates in the script that draws the map (not always there). */
function parsePlace(page: HTMLElement, html: string): WrittenPlace | null {
  const [, latitude, longitude] = html.match(/'latitude':\s*(-?[\d.]+),\s*'longitude':\s*(-?[\d.]+)/) ?? [];
  const card = page.querySelector(".card-place");
  const venueName = textOf(card?.querySelector(".card-title"));
  const address = textOf(card?.querySelector(".card-text"));
  if (!venueName && !address && !latitude) return null;
  return {
    venueName,
    address,
    latitude: latitude && longitude ? Number(latitude) : null,
    longitude: latitude && longitude ? Number(longitude) : null,
  };
}

function textOf(element: HTMLElement | null | undefined): string | null {
  return element?.textContent.replace(/\s+/g, " ").trim() || null;
}
