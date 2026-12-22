import type { EventCategory, ImportedEvent } from "whats-around-me-event-contract";

import type { PlaceQuery } from "../../places/known-places";
import type { LocatedPlaces } from "../../places/locate-places";
import type { TicinoTown } from "../../places/ticino-towns";
import { articleText, plainText } from "../../text/html-text";
import { slug } from "../../text/slug";
import { scheduleOf } from "./agenda-schedule";
import { townOf } from "./agenda-towns";
import type { AgendaEvent, AgendaListItem } from "./agenda-types";

/** Translates one event of the Ticino cultural agenda into the shared contract. Pure: no I/O. */
export class AgendaEventMapper {
  private static readonly PAGE = "https://www4.ti.ch/decs/dcsu/osservatorio/agenda-culturale/cerca-evento/dettaglio";

  /** The collections of a museum, open all year: a place to visit, not an event. */
  private static readonly PERMANENT = "Mostra permanente";

  /** What it is (tipologia) says more than its field (ambito): a screening about music is a film. */
  private static readonly CATEGORY_BY_KIND: Readonly<Record<string, EventCategory>> = {
    Concerto: "music",
    Proiezione: "film",
    "Mostra temporanea/Installazione": "art",
  };

  private static readonly CATEGORY_BY_FIELD: Readonly<Record<string, EventCategory>> = {
    Musica: "music",
    "Arti sceniche – Teatro": "theatre",
    "Arti sceniche – Danza": "theatre",
    "Cinema e audiovisivi": "film",
    "Arti visive": "art",
    // Carnival, Christmas in the square.
    "Etnografia e cultura popolare": "celebration",
  };

  /** Talks, readings and guided visits keep "other": a talk about music is not a concert. */
  private static readonly KINDS_WITHOUT_FIELD: ReadonlySet<string> = new Set(["Conferenza/Convegno", "Presentazione", "Visita guidata", "Laboratorio"]);

  private static readonly FREE = "12";
  private static readonly FOR_YOUNG_PEOPLE = "13";

  private static readonly STREET = /^(via|viale|piazza|piazzetta|piazzale|largo|riva|corso|contrada|salita|strada|stradone|vicolo|lungolago|quai|sentiero)\b/i;

  /** Not a place that can be searched: a map would answer with some unrelated point ("Centro città" in Lugano, 4 km off). */
  private static readonly WHOLE_TOWN = /^(centro|nucleo)( città| cittadino| storico| paese)?$|^(diversi|vari|varie|più) (luoghi|sedi|spazi)\b/i;

  /** Decided from the list alone, so the other events are not even read. */
  static isWorthReading(item: AgendaListItem): boolean {
    return item.tipologia !== AgendaEventMapper.PERMANENT;
  }

  /**
   * The place to search on the map: the street when there is one ("Via Foce 1, Lugano"), which maps know better than
   * the name of a hall; otherwise the venue. Null when there is nothing to search.
   */
  static queryFor(raw: AgendaEvent): PlaceQuery | null {
    const [{ luogo, localita, npa }] = raw.evento;
    const town = townOf(localita, npa);
    if (!town || !luogo?.trim()) return null;
    const { venue, street } = AgendaEventMapper.venueAndStreet(luogo);
    if (!street && AgendaEventMapper.WHOLE_TOWN.test(venue)) return null;
    return { text: `${street ?? luogo.trim()}, ${town.name}`, near: { latitude: town.latitude, longitude: town.longitude } };
  }

  /** Null for an event without a readable date or outside the region (online, or in Como). */
  toImportedEvent(raw: AgendaEvent, located: LocatedPlaces): ImportedEvent | null {
    const [texts] = raw.evento;
    const schedule = scheduleOf(raw.appuntamenti);
    const town = townOf(texts.localita, texts.npa);
    const title = plainText(texts.titolo, 300);
    if (!schedule || !town || !title) return null;
    return {
      sourceId: texts.id,
      groupId: null,
      title,
      description: articleText([texts.sottotitolo, texts.descrizione].filter(Boolean).join("<br>"), 4000),
      category: AgendaEventMapper.category(raw),
      ...schedule,
      ...AgendaEventMapper.place(raw, town, located),
      edition: null,
      suggestedCompany: AgendaEventMapper.has(raw, AgendaEventMapper.FOR_YOUNG_PEOPLE) ? ["family"] : ["everyone"],
      // Photos and posters belong to the organisers: the agenda's licence does not name them.
      image: null,
      admission: AgendaEventMapper.has(raw, AgendaEventMapper.FREE) ? { kind: "free", prices: null } : null,
      url: `${AgendaEventMapper.PAGE}/${texts.id}/${slug(title, 80).replaceAll("-", "_") || "evento"}`,
      translations: {},
    };
  }

  /** The point found for the street; otherwise only the town, and the app says that the distance is approximate. */
  private static place(raw: AgendaEvent, town: TicinoTown, located: LocatedPlaces) {
    const found = located.get(AgendaEventMapper.queryFor(raw)?.text ?? "");
    if (!found) return { venueName: null, address: town.name, latitude: town.latitude, longitude: town.longitude };
    const { venue, street } = AgendaEventMapper.venueAndStreet(raw.evento[0].luogo ?? "");
    return { venueName: venue.slice(0, 300), address: [street, town.name].filter(Boolean).join(", "), latitude: found.latitude, longitude: found.longitude };
  }

  /** "Museo in erba, Riva Caccia 1" → the venue and its street. */
  private static venueAndStreet(place: string): { venue: string; street: string | null } {
    const parts = place.split(",").map((part) => part.trim()).filter(Boolean);
    const street = parts.length > 1 && AgendaEventMapper.STREET.test(parts[parts.length - 1]) ? parts.pop()! : null;
    return { venue: parts.join(", "), street };
  }

  private static category(raw: AgendaEvent): EventCategory {
    const kind = raw.tipologia[0]?.descrizione_tipologia.trim() ?? "";
    if (AgendaEventMapper.KINDS_WITHOUT_FIELD.has(kind)) return "other";
    const field = raw.ambiti[0]?.descrizione_ambito.trim() ?? "";
    return AgendaEventMapper.CATEGORY_BY_KIND[kind] ?? AgendaEventMapper.CATEGORY_BY_FIELD[field] ?? "other";
  }

  private static has(raw: AgendaEvent, characteristic: string): boolean {
    return raw.caratteristiche.some(({ id }) => id === characteristic);
  }
}
