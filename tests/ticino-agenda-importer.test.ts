import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import { HttpError } from "../src/http/http-error";
import type { PatientTextFetcher } from "../src/http/text-fetcher";
import { AgendaClient } from "../src/importers/ticino-agenda/agenda-client";
import { AgendaEventMapper } from "../src/importers/ticino-agenda/agenda-event-mapper";
import { scheduleOf } from "../src/importers/ticino-agenda/agenda-schedule";
import { townOf } from "../src/importers/ticino-agenda/agenda-towns";
import type { AgendaAppointment, AgendaEvent } from "../src/importers/ticino-agenda/agenda-types";
import { AGENDA_TERMS, TicinoAgendaImporter } from "../src/importers/ticino-agenda/ticino-agenda-importer";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";
import { WebsitePermission } from "../src/permission/website-permission";
import type { Coordinates, KnownPlaces, PlaceQuery } from "../src/places/known-places";

/** Real answers of the API, read on 2026-12-21. */
const EVENTS: AgendaEvent[] = JSON.parse(readFileSync("tests/fixtures/ticino-agenda/events.json", "utf8"));
const API = "https://www3.ti.ch/Servizi/DECS/AC/v1/eventi/";
const TERMS_PAGE = `https://www4.ti.ch${AGENDA_TERMS.legalNotesPath}`;
const LICENCE = "<p>I dati solo liberamente utilizzabili anche tramite <a>API-webservice</a> (licenza <a>Creative commons CC BY-SA 4.0</a>).</p>";

class FakeCanton implements PatientTextFetcher {
  readonly asked: string[] = [];
  constructor(private readonly termsPage: string) {}
  waitAtLeast(): void {}
  async get(url: string): Promise<string> {
    this.asked.push(url);
    if (url.endsWith("/robots.txt")) return "User-agent: *\nAllow: /";
    if (url === TERMS_PAGE) return this.termsPage;
    if (url === `${API}?records=all`) {
      const list = EVENTS.map((event) => ({ id_evento: event.evento[0].id, tipologia: event.tipologia[0].descrizione_tipologia }));
      return JSON.stringify([...list, { id_evento: "1", tipologia: "Mostra permanente" }, { id_evento: "2", tipologia: "Concerto" }]);
    }
    if (!url.startsWith(`${API}?id=`)) throw new HttpError(url, 404);
    return JSON.stringify(EVENTS.filter((event) => url.endsWith(`=${event.evento[0].id}`)));
  }
}

class FakePlaces implements KnownPlaces {
  readonly asked: string[] = [];
  constructor(private readonly known: Record<string, Coordinates | null> = {}) {}
  async find({ text }: PlaceQuery) {
    return this.known[text];
  }
  async ask({ text }: PlaceQuery) {
    this.asked.push(text);
  }
  async wanted() {
    return [];
  }
  async remember() {}
}

function importerWith({ places = new FakePlaces(), terms = LICENCE } = {}) {
  const canton = new FakeCanton(terms);
  const importer = new TicinoAgendaImporter(new WebsitePermission(canton, "test-agent", AGENDA_TERMS), new AgendaClient(canton), new AgendaEventMapper(), places);
  return { canton, importer };
}

const appointment = (data_inizio: string, ora_inizio: string | null = null, data_fine: string | null = null, ora_fine: string | null = null): AgendaAppointment => ({ data_inizio, ora_inizio, data_fine, ora_fine });

describe("Ticino cultural agenda", () => {
  it("gives valid events, without online ones and those outside the region", async () => {
    const events = await importerWith().importer.run();
    for (const event of events) importedEventSchema.parse(event);
    expect(events.map((event) => event.sourceId)).toEqual(["110695", "110368", "109788", "110568"]);
  });

  it("never opens permanent exhibitions, and skips an event removed after the list", async () => {
    const { canton, importer } = importerWith();
    await importer.run();
    expect(canton.asked).not.toContain(`${API}?id=1`);
    expect(canton.asked).toContain(`${API}?id=2`);
  });

  it("reads texts, times, free entry and links back to the agenda", async () => {
    const [gospel, choir] = await importerWith().importer.run();
    expect(gospel).toMatchObject({ title: "Eric Waddell & The Abundant Life Singers", category: "music", openingHours: "18:00, 20:30", admission: null, image: null });
    expect(gospel.description).toMatch(/^Gospel di Natale\n\nTorna il tradizionale concerto .* più apprezzati/);
    expect(choir).toMatchObject({ firstDay: "2026-12-21", openingHours: "19:30–21:00", admission: { kind: "free", prices: null } });
    expect(choir.url).toBe("https://www4.ti.ch/decs/dcsu/osservatorio/agenda-culturale/cerca-evento/dettaglio/110368/coro_della_radiotelevisione_svizzera");
  });

  it("stays in the town, without a venue, until the street is found on the map", async () => {
    const places = new FakePlaces();
    const [before] = await importerWith({ places }).importer.run();
    expect(before).toMatchObject({ venueName: null, address: "Lugano" });
    expect(places.asked).toContain("Piazza Bernardino Luini 6, Lugano");

    const known = new FakePlaces({ "Piazza Bernardino Luini 6, Lugano": { latitude: 45.9993, longitude: 8.9484 } });
    const [after] = await importerWith({ places: known }).importer.run();
    expect(after).toMatchObject({ venueName: "Sala teatro LAC", address: "Piazza Bernardino Luini 6, Lugano", latitude: 45.9993, longitude: 8.9484 });
  });

  it.each(["Centro città", "Nucleo storico", "Diversi luoghi"])("does not search %s on the map: it is the whole town", (luogo) => {
    const [event] = EVENTS;
    expect(AgendaEventMapper.queryFor({ ...event, evento: [{ ...event.evento[0], luogo }] })).toBeNull();
  });

  it("stops when the licence is gone", async () => {
    const { importer } = importerWith({ terms: LICENCE.replace("BY-SA", "BY-NC") });
    await expect(importer.run()).rejects.toThrow(PermissionDeniedError);
  });
});

describe("scheduleOf", () => {
  it("reads one long period as continuous, without hours", () => {
    expect(scheduleOf([appointment("venerdì  6 novembre 2026", "09:00", "giovedì 31 dicembre 2026", "17:00")])).toEqual({ firstDay: "2026-11-06", lastDay: "2026-12-31", days: [], openingHours: null });
  });

  it("lists the days of several appointments and gives hours only when they never change", () => {
    const same = [appointment("lunedì 11 gennaio 2027", "20:30"), appointment("martedì 12 gennaio 2027", "20:30")];
    expect(scheduleOf(same)).toMatchObject({ days: ["2027-01-11", "2027-01-12"], openingHours: "20:30" });
    expect(scheduleOf([same[0], appointment("martedì 12 gennaio 2027", "17:00")])?.openingHours).toBeNull();
    expect(scheduleOf([same[0], appointment("martedì 12 gennaio 2027", "00:00")])?.openingHours).toBeNull();
  });

  it("gives nothing without a readable date", () => expect(scheduleOf([appointment("da definire")])).toBeNull());
});

describe("townOf", () => {
  it.each([
    ["Lugano", "6900", "Lugano"],
    ["Locarno, Ascona", "6600", "Locarno"],
    ["San Nazzaro", "6575", "San Nazzaro"],
  ])("%s", (names, postcode, town) => expect(townOf(names, postcode)?.name).toBe(town));

  it("knows nothing outside the region", () => {
    expect(townOf("Online", null)).toBeNull();
    expect(townOf("Como", "22100")).toBeNull();
  });
});
