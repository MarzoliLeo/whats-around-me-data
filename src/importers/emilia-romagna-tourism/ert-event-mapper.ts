import type { Admission, AdmissionKind, EventCategory, EventImage, ImportedEvent, SuggestedCompany, TranslatedTexts } from "whats-around-me-event-contract";

import type { ErtAttachment, ErtEvent, ErtLocation, ErtTicketing } from "./api-types";

type PlacedLocation = ErtLocation & { lat: number; lng: number };

const MAX_TITLE = 300;
const MAX_DESCRIPTION = 4000;
const MAX_PRICES = 500;

/** Translates one Emilia-Romagna Tourism event into the shared contract. Pure: no I/O. */
export class ErtEventMapper {
  /** Category ids from GET /events/categories, in order of precedence when an event has several. */
  private static readonly CATEGORY_BY_ID: ReadonlyArray<[number, EventCategory]> = [
    [1013, "food-festival"], // Eventi enogastronomici
    [1008, "fair"], // Fiere & Congressi
    [1009, "fair"], // Mercatini e Mostre Mercato
    [1011, "music"], // Musica
    [1016, "theatre"], // Opera, teatro e danza
    [1001, "film"], // Cinema
    [1010, "art"], // Mostre ed Arte
    [1014, "sport"], // Eventi sportivi
    [50047, "family"], // Per famiglie
    [1002, "celebration"], // Spettacoli di strada e tradizioni
    [50046, "celebration"], // Natale / Mercati di Natale
    [50045, "celebration"], // Festival
  ];

  /** Target ids: 6001 Famiglia, 6002 Amici/Solo, 6003 Coppia. */
  private static readonly COMPANY_BY_TARGET: Readonly<Record<number, SuggestedCompany[]>> = {
    6001: ["family"],
    6002: ["friends", "solo"],
    6003: ["couple"],
  };

  /** Type 4 ("Vedi sito web") is left out: the source does not say. */
  private static readonly ADMISSION_BY_TYPE: Readonly<Record<string, AdmissionKind>> = { 1: "paid", 2: "free", 3: "partly-paid" };

  /** A list of exactly two days this far apart is the start and end of a continuous event, not two dates. */
  private static readonly MAX_GAP_BETWEEN_TWO_DATES = 14;

  /** "51ª Fiera del Formaggio" → 51. Only a leading ordinal counts, so dates like "2 agosto" are ignored. */
  static parseEdition(title: string): number | null {
    const match = title.trim().match(/^(\d{1,3})\s*[ªº°a]\s/i);
    return match ? Number(match[1]) : null;
  }

  /**
   * The days the event is on, or an empty list for a continuous event.
   * The source sometimes lists only the first and last day of an event that runs every day in between
   * ("Forlì che brilla", 8 December – 6 January): read that as continuous.
   */
  static scheduledDays(dates: ErtEvent["dates"]): string[] {
    const days = dates.dates ?? [];
    const onlyEnds = days.length === 2 && days[0] === dates.from && days[1] === dates.to;
    if (onlyEnds && daysBetween(dates.from, dates.to) > ErtEventMapper.MAX_GAP_BETWEEN_TWO_DATES) return [];
    return days;
  }

  /** Free or paid, with the prices as the source writes them. Null when it does not say. */
  static admission(ticketing: ErtTicketing | null | undefined): Admission | null {
    const kind = ErtEventMapper.ADMISSION_BY_TYPE[String(ticketing?.type ?? "")];
    if (!ticketing || !kind) return null;
    if (kind === "free") return { kind, prices: null };
    const rates: [string, string | null | undefined][] = [
      ["Intero", ticketing.full_rate],
      ["Ridotto", ticketing.reduced_rate],
      ["Gratuito", ticketing.gratuity],
    ];
    const written = rates.flatMap(([label, rate]) => {
      const text = plainText(rate, MAX_PRICES);
      return text ? [`${label}: ${text}`] : [];
    });
    return { kind, prices: plainText(written.join("; "), MAX_PRICES) };
  }

  /** The picture marked as primary, otherwise the first one. Only web addresses over https. */
  static cover(attachments: ErtAttachment[]): EventImage | null {
    const pictures = attachments.filter((picture) => picture.url?.startsWith("https://"));
    const cover = pictures.find((picture) => picture.is_primary === 1) ?? pictures[0];
    if (!cover) return null;
    return {
      url: cover.url,
      width: positive(cover.width),
      height: positive(cover.height),
      credit: plainText(cover.copyright, 300),
      licence: plainText(cover.license, 100),
      licenceUrl: cover.license_url?.startsWith("http") ? cover.license_url : null,
    };
  }

  /**
   * One imported event per place with coordinates. An event held in several places (Christmas across a valley)
   * becomes one event per place, sharing the same groupId: the app shows the one nearest to the visitor.
   * `english` is the same event from the English feed, when the source translated it.
   */
  toImportedEvents(raw: ErtEvent, english: ErtEvent | undefined): ImportedEvent[] {
    const places = (raw.locations ?? []).filter((l): l is PlacedLocation => l.lat != null && l.lng != null);
    const several = places.length > 1;
    const translation = english ? ErtEventMapper.translated(english) : null;
    return places.map((place, index) => ({
      sourceId: several ? `${raw.id}-${index + 1}` : String(raw.id),
      groupId: several ? String(raw.id) : null,
      title: raw.title.trim().slice(0, MAX_TITLE),
      description: ErtEventMapper.description(raw),
      category: this.category(raw),
      firstDay: raw.dates.from,
      lastDay: raw.dates.to || raw.dates.from,
      days: ErtEventMapper.scheduledDays(raw.dates),
      openingHours: plainText(raw.times?.friendly_text, 300),
      venueName: plainText(place.title, 300),
      address: plainText([place.address, place.number, place.city].filter(Boolean).join(" "), 500),
      latitude: place.lat,
      longitude: place.lng,
      edition: ErtEventMapper.parseEdition(raw.title),
      suggestedCompany: this.company(raw),
      image: ErtEventMapper.cover(raw.attachments ?? []),
      admission: ErtEventMapper.admission(raw.ticketing),
      url: raw.permalink,
      translations: translation ? { en: translation } : {},
    }));
  }

  /** The English texts, or null when the translation has none. Dates, places and pictures are the Italian ones. */
  private static translated(english: ErtEvent): TranslatedTexts | null {
    const texts: TranslatedTexts = {
      title: plainText(english.title, MAX_TITLE),
      description: ErtEventMapper.description(english),
      url: english.permalink?.startsWith("http") ? english.permalink : null,
      openingHours: plainText(english.times?.friendly_text, 300),
    };
    return Object.values(texts).some((value) => value !== null) ? texts : null;
  }

  /**
   * The whole text when there is one: the excerpt stops after ~200 characters with "(...)", in the middle of a word.
   * Then the excerpt, then the subtitle (a tagline, as in "Salone Internazionale dell'Alimentazione").
   */
  private static description(raw: ErtEvent): string | null {
    return articleText(raw.description, MAX_DESCRIPTION) ?? plainText(raw.excerpt, MAX_DESCRIPTION) ?? plainText(raw.subtitle, MAX_DESCRIPTION);
  }

  private category(raw: ErtEvent): EventCategory {
    const ids = new Set((raw.category ?? []).map((term) => term.id));
    return ErtEventMapper.CATEGORY_BY_ID.find(([id]) => ids.has(id))?.[1] ?? "other";
  }

  private company(raw: ErtEvent): SuggestedCompany[] {
    const company = (raw.target ?? []).flatMap((term) => ErtEventMapper.COMPANY_BY_TARGET[term.id] ?? []);
    return company.length > 0 ? [...new Set(company)] : ["everyone"];
  }
}

function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000);
}

function positive(value: number | null | undefined): number | null {
  return value && Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * An HTML article as plain text that keeps its paragraphs (one empty line between them). Longer than `max`, it stops
 * at the end of the last whole sentence that fits, followed by "…".
 */
function articleText(html: string | null | undefined, max: number): string | null {
  const paragraphs = decodeEntities((html ?? "").replace(/<\/(p|div|h\d|li)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const text = paragraphs.join("\n\n");
  if (text.length === 0) return null;
  if (text.length <= max) return text;
  const room = text.slice(0, max - 1);
  const sentenceEnd = Math.max(room.lastIndexOf(". "), room.lastIndexOf(".\n"));
  return `${(sentenceEnd > max / 2 ? room.slice(0, sentenceEnd + 1) : room).trimEnd()}…`;
}

/** The entities the source writes: &amp;, &nbsp;, &#8217; and the like. */
function decodeEntities(text: string): string {
  const named: Record<string, string> = { amp: "&", nbsp: " ", quot: '"', apos: "'", lt: "<", gt: ">", egrave: "è", eacute: "é", agrave: "à", ograve: "ò", ugrave: "ù", igrave: "ì" };
  return text.replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (entity, code: string) => {
    if (code.startsWith("#x") || code.startsWith("#X")) return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
    if (code.startsWith("#")) return String.fromCodePoint(Number(code.slice(1)));
    return named[code.toLowerCase()] ?? entity;
  });
}

/** Strips HTML tags and extra whitespace, cut to `max` characters; null for empty text. */
function plainText(text: string | null | undefined, max: number): string | null {
  const plain = (text ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (plain.length === 0) return null;
  return plain.length <= max ? plain : `${plain.slice(0, max - 1).trimEnd()}…`;
}
