import type { ImportedEvent } from "whats-around-me-event-contract";

import { categoryByTitle } from "../../text/category-by-title";
import { plainText } from "../../text/html-text";
import { daysOf } from "../../text/italian-dates";
import type { ByLanguage, HubEvent, HubEventDate } from "./open-data-hub-types";

/** Translates the events of the Open Data Hub into the shared contract. Pure: no I/O. */
export class HubEventMapper {
  /** Buses, baths, tickets, lessons and school holidays are published as events too. */
  private static readonly NOT_AN_EVENT = /skibus|shuttle|elioterapia|vasca termale|biglietto online|^(vacanze|test|corso|corsi|lezione|lezioni|pacchetto)\b|ferien$/i;
  /** On more days than these it is something always on offer (a museum, a stable), except exhibitions. */
  private static readonly MAX_DAYS = 120;
  /** The calendar of the tourist offices of South Tyrol: it opens any of their events by its id. */
  private static readonly CALENDAR = { it: "https://mysuedtirol.info/it/eventi?eventid=", en: "https://mysuedtirol.info/en/events?eventid=" };

  /** Null when it is not an event to show: not open data, without a place, without a title, or all in the past. */
  toImportedEvent(event: HubEvent, today: string): ImportedEvent | null {
    const title = titleIn(event, "it") ?? titleIn(event, "de") ?? titleIn(event, "en");
    const [place] = event.GpsInfo ?? [];
    const isOpen = event.LicenseInfo?.License === "CC0" && !event.LicenseInfo.ClosedData;
    if (!isOpen || !place || !title || HubEventMapper.NOT_AN_EVENT.test(title)) return null;

    const dates = (event.EventDate ?? []).filter((date) => date.Cancelled !== "1" && date.To.slice(0, 10) >= today);
    const days = [...new Set(dates.flatMap(({ From, To }) => daysOf({ firstDay: From.slice(0, 10), lastDay: To.slice(0, 10) })))].filter((day) => day >= today).sort();
    const category = categoryByTitle([title, titleIn(event, "de")].filter(Boolean).join(" | ")) ?? "other";
    if (days.length === 0 || (days.length > HubEventMapper.MAX_DAYS && category !== "art")) return null;

    return {
      sourceId: event.Id.toLowerCase(),
      groupId: null,
      title,
      description: null,
      category,
      firstDay: days[0],
      lastDay: days[days.length - 1],
      days: dates.length > 1 ? days : [],
      openingHours: hoursOf(dates),
      venueName: null,
      address: addressOf(event),
      latitude: place.Latitude,
      longitude: place.Longitude,
      edition: null,
      suggestedCompany: category === "family" ? ["family"] : ["everyone"],
      image: null,
      url: inOrder(event.EventUrls?.[0]?.Url).find(isWebAddress) ?? HubEventMapper.CALENDAR.it + event.Id,
      translations: { en: { title: titleIn(event, "en"), description: null, openingHours: null, url: HubEventMapper.englishAddress(event) } },
    };
  }

  private static englishAddress(event: HubEvent): string {
    const published = event.EventUrls?.[0]?.Url?.en;
    return published && isWebAddress(published) ? published : HubEventMapper.CALENDAR.en + event.Id;
  }
}

/** "...", or one word that says nothing: "MOSTRA", "Sagra". */
const EMPTY_TITLE = /^\W*$|^\W*(mostra|sagra|mercatino|mercato|concerto|festa|evento)\W*$/i;

function titleIn(event: HubEvent, language: keyof ByLanguage<unknown>): string | null {
  const title = plainText(event.Detail?.[language]?.Title, 300);
  return title && !EMPTY_TITLE.test(title) ? title : null;
}

/** "Piazza Walther, Bolzano"; the contact's address is where the event takes place. */
function addressOf(event: HubEvent): string | null {
  const [contact] = inOrder(event.ContactInfos);
  return plainText([contact?.Address, contact?.City].filter(Boolean).join(", "), 500);
}

/** The hours, only when they are the same on every date. */
function hoursOf(dates: HubEventDate[]): string | null {
  const hours = new Set(dates.map(({ Begin, End }) => {
    const [begin, end] = [Begin?.slice(0, 5) ?? "00:00", End?.slice(0, 5) ?? "00:00"];
    if (begin === "00:00") return null;
    return end === "00:00" || end === "23:59" || end === begin ? begin : `${begin}–${end}`;
  }));
  return hours.size === 1 ? [...hours][0] : null;
}

function inOrder<T>(texts: ByLanguage<T> | undefined): T[] {
  return [texts?.it, texts?.de, texts?.en].filter((text): text is NonNullable<typeof text> => Boolean(text));
}

function isWebAddress(address: string): boolean {
  return /^https?:\/\//i.test(address) && URL.canParse(address);
}
