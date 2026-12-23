import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import { HttpError } from "../src/http/http-error";
import type { PatientTextFetcher } from "../src/http/text-fetcher";
import type { Municipality } from "../src/importers/municipium/municipalities";
import { MUNICIPALITIES } from "../src/importers/municipium/municipalities";
import { MunicipiumClient } from "../src/importers/municipium/municipium-client";
import { MunicipiumEventMapper } from "../src/importers/municipium/municipium-event-mapper";
import { MunicipiumImporter } from "../src/importers/municipium/municipium-importer";
import type { Coordinates, KnownPlaces, PlaceQuery } from "../src/places/known-places";
import { parseEventList, parseEventPage } from "../src/importers/municipium/municipium-pages";
import { MUNICIPIUM_TERMS } from "../src/importers/municipium/municipium-permission";
import type { PublishedEvent } from "../src/town-pages/event-page";
import { PageReader } from "../src/town-pages/page-reader";
import type { PageStore, RememberedPages } from "../src/town-pages/page-store";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";
import { queryInTown } from "../src/places/town-place";
import { WebsitePermission } from "../src/permission/website-permission";

const fixture = (name: string) => readFileSync(`tests/fixtures/municipium/${name}.html`, "utf8");

const TOWN: Municipality = { id: "forli", name: "Forlì", website: "https://www.comune.forli.fc.it", latitude: 44.2227, longitude: 12.0413 };
const NOW = Date.parse("2026-12-01T03:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const PRESEPI = "/it/eventi/37-rassegna-di-presepi-citta-di-forli";
const LICENCE =
  "<p>i dati sono rilasciati con licenza CC-BY 4.0. Gli utenti sono liberi di condividere per qualsiasi fine, anche commerciale.</p>";

/** A website in memory: address → page, or the HTTP status of the error. Remembers what was asked. */
class FakeWebsite implements PatientTextFetcher {
  readonly asked: string[] = [];
  pauseMs = 0;
  constructor(private readonly pages: Record<string, string | number>) {}
  waitAtLeast(milliseconds: number): void {
    this.pauseMs = milliseconds;
  }
  async get(url: string): Promise<string> {
    const path = url.replace(TOWN.website, "");
    this.asked.push(path);
    const page = this.pages[path] ?? 404;
    if (typeof page === "number") throw new HttpError(url, page);
    return page;
  }
}

const OPEN = { "/robots.txt": "User-agent: *\nAllow: /", "/it/legal_notices": LICENCE, "/it/eventi?page=1": fixture("list") };

class MemoryPageStore implements PageStore {
  saved: RememberedPages = {};
  async load() {
    return this.saved;
  }
  async save(_source: string, pages: RememberedPages) {
    this.saved = pages;
  }
}

class MemoryKnownPlaces implements KnownPlaces {
  readonly asked: string[] = [];
  constructor(readonly found: Record<string, Coordinates | null> = {}) {}
  async find(query: PlaceQuery) {
    return this.found[query.text];
  }
  async ask(query: PlaceQuery) {
    this.asked.push(query.text);
  }
  async wanted() {
    return [];
  }
  async remember() {}
}

function importer(pages: Record<string, string | number>, store = new MemoryPageStore(), now = NOW, places = new MemoryKnownPlaces()) {
  const website = new FakeWebsite(pages);
  const permission = new WebsitePermission(website, "test-agent", MUNICIPIUM_TERMS);
  const client = new MunicipiumClient(website);
  const reader = new PageReader(client, store, () => now);
  return { website, store, importer: new MunicipiumImporter(TOWN, permission, client, reader, new MunicipiumEventMapper(), places) };
}

describe("Municipium permission", () => {
  it.each<[string, Record<string, string | number>]>([
    ["robots.txt closes the events", { ...OPEN, "/robots.txt": "User-agent: *\nDisallow: /" }],
    ["the legal notes are gone", { ...OPEN, "/it/legal_notices": 404 }],
    ["the licence changed", { ...OPEN, "/it/legal_notices": LICENCE.replace("CC-BY 4.0", "CC BY-NC 4.0") }],
    ["commercial use is no longer stated", { ...OPEN, "/it/legal_notices": LICENCE.replace(", anche commerciale", "") }],
  ])("reads no event when %s", async (_name, pages) => {
    const { website, importer: municipium } = importer(pages);
    await expect(municipium.run()).rejects.toBeInstanceOf(PermissionDeniedError);
    expect(website.asked.filter((path) => path.startsWith("/it/eventi"))).toEqual([]);
  });

  it("treats a website that does not answer as a normal failure, to be retried", async () => {
    const { importer: municipium } = importer({ ...OPEN, "/it/legal_notices": 503 });
    await expect(municipium.run()).rejects.toBeInstanceOf(HttpError);
  });
});

describe("what may be opened", () => {
  it("leaves out a page robots.txt closes, and waits as long as it asks", async () => {
    const robots = `User-agent: *\nAllow: /\nDisallow: ${PRESEPI}\nCrawl-delay: 7`;
    const { website, importer: municipium } = importer({ ...OPEN, "/robots.txt": robots, [PRESEPI]: fixture("event") });
    expect((await municipium.run()).map((event) => event.url)).not.toContain(TOWN.website + PRESEPI);
    expect(website.asked).not.toContain(PRESEPI);
    expect(website.pauseMs).toBe(7000);
  });

  it("never opens another website: the licence speaks only for this one", async () => {
    const elsewhere = "https://www.example.com/it/eventi/presepi";
    const list = fixture("list").replaceAll(TOWN.website + PRESEPI, elsewhere);
    const { website, importer: municipium } = importer({ ...OPEN, "/it/eventi?page=1": list });
    await municipium.run();
    expect(website.asked).not.toContain(elsewhere);
  });
});

describe("remembered pages", () => {
  const pages = { ...OPEN, [PRESEPI]: fixture("event") };
  /** Runs the import once on `firstRun`, again after `days`; says whether the second one opened the event's page. */
  async function opensAgain(firstRun: string, days: number, secondPages: Record<string, string | number> = pages) {
    const first = Date.parse(firstRun);
    const { store, importer: before } = importer(pages, undefined, first);
    const events = await before.run();
    const { website, importer: after } = importer(secondPages, store, first + days * DAY_MS);
    if (secondPages === pages) expect(await after.run()).toEqual(events);
    else await after.run();
    return website.asked.includes(PRESEPI);
  }

  it("does not open again a page read yesterday", async () => {
    expect(await opensAgain("2026-11-20T03:00:00Z", 1)).toBe(false);
  });

  it("opens it again after a week", async () => {
    expect(await opensAgain("2026-11-20T03:00:00Z", 7)).toBe(true);
  });

  it("opens it every day when the event is about to start", async () => {
    expect(await opensAgain("2026-12-07T03:00:00Z", 1)).toBe(true);
  });

  it("opens it again when the list shows different dates", async () => {
    const moved = fixture("list").replace("10 dicembre 2026", "12 dicembre 2026");
    expect(moved).not.toBe(fixture("list"));
    expect(await opensAgain("2026-11-20T03:00:00Z", 1, { ...pages, "/it/eventi?page=1": moved })).toBe(true);
  });

  it("forgets events no longer in the list", async () => {
    const { store, importer: before } = importer(pages);
    await before.run();
    expect(Object.keys(store.saved)).toEqual([TOWN.website + PRESEPI]);
    await importer({ ...OPEN, "/it/eventi?page=1": "non sono previsti eventi" }, store).importer.run();
    expect(store.saved).toEqual({});
  });
});

describe("Municipium importer", () => {
  it("reads the list and the page of each event, skipping meetings and events taken down", async () => {
    const { website, importer: municipium } = importer({ ...OPEN, "/it/eventi/37-rassegna-di-presepi-citta-di-forli": fixture("event") });
    const events = await municipium.run();
    expect(events.map((event) => event.title)).toEqual(["37° rassegna di Presepi Città di Forlì"]);
    expect(website.asked.some((path) => path.includes("un-opera-al-mese"))).toBe(false);
  });

  it("has one source per municipality, with names the app accepts", () => {
    const ids = MUNICIPALITIES.map((town) => town.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(`municipium-${id}`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe("Municipium pages", () => {
  it("reads the cards of the list", () => {
    expect(parseEventList(fixture("list"))).toContainEqual({
      url: "https://www.comune.forli.fc.it/it/eventi/37-rassegna-di-presepi-citta-di-forli",
      title: "37° rassegna di Presepi Città di Forlì",
      when: "Da 10 dicembre 2026 a 6 gennaio 2027",
      kind: "Celebrazione religiosa",
    });
  });

  it("accepts a list without events, refuses a page it does not know", () => {
    expect(parseEventList("<main>In questo momento non sono previsti eventi.</main>")).toEqual([]);
    expect(() => parseEventList("<main>Sito in manutenzione</main>")).toThrow("unknown layout");
  });

  it("keeps the place written on a page that draws no map", () => {
    const page = fixture("event").replace(/'latitude':[^,]+,\s*'longitude':[^,}]+/, "");
    expect(parseEventPage(page).place).toEqual({
      venueName: "Viale Ceccarini",
      address: "Viale Maria Ceccarini, 47838 Riccione RN, Italia",
      latitude: null,
      longitude: null,
    });
  });

  it("reads place and times of an event", () => {
    expect(parseEventPage(fixture("event"))).toEqual({
      place: {
        venueName: "Viale Ceccarini",
        address: "Viale Maria Ceccarini, 47838 Riccione RN, Italia",
        latitude: 44.0018545,
        longitude: 12.6594023,
      },
      startTime: "17:00",
      endTime: "19:00",
      admission: "free",
    });
  });
});

describe("MunicipiumEventMapper", () => {
  const place = { venueName: "Teatro Diego Fabbri", address: "Corso Diaz, 47, Forlì", latitude: 44.2204, longitude: 12.0379 };
  const published = (title: string, when: string, page: Partial<PublishedEvent["page"]> = {}): PublishedEvent => ({
    card: { url: `${TOWN.website}/it/eventi/${encodeURIComponent(title)}`, title, when, kind: "Spettacolo teatrale" },
    page: { place, startTime: "21:00", endTime: "23:00", admission: null, ...page },
  });
  const map = (...events: PublishedEvent[]) => new MunicipiumEventMapper().toImportedEvents(TOWN, events);

  it("puts the evenings of the same show together and keeps different shows apart", () => {
    const events = map(published("Amleto", "22 dicembre 2026"), published("Amleto", "19 dicembre 2026"), published("Otello", "20 dicembre 2026"));
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      sourceId: "amleto--teatro-diego-fabbri",
      category: "theatre",
      firstDay: "2026-12-19",
      lastDay: "2026-12-22",
      days: ["2026-12-19", "2026-12-22"],
      openingHours: "21:00–23:00",
    });
    for (const event of events) expect(importedEventSchema.safeParse(event).success).toBe(true);
  });

  it("gives no opening hours for an event of several weeks", () => {
    expect(map(published("Presepi", "Da 10 dicembre 2026 a 6 gennaio 2027"))[0]).toMatchObject({ days: [], openingHours: null });
  });

  it("puts an event without a place, or with a wrong one, in the town", () => {
    const atTown = { address: "Forlì", latitude: TOWN.latitude, longitude: TOWN.longitude };
    const [missing, wrong] = map(
      published("Senza luogo", "19 dicembre 2026", { place: null }),
      published("Luogo sbagliato", "19 dicembre 2026", { place: { ...place, latitude: 40.1, longitude: 18.2 } }),
    );
    expect(missing).toMatchObject({ ...atTown, venueName: null });
    // Without coordinates the venue is not given: the app then says that the distance is approximate.
    expect(wrong).toMatchObject({ ...atTown, venueName: null });
  });

  it("puts a place written without a map where the search found it, keeping the same id", () => {
    const written = { venueName: "Piazza Saffi", address: "Piazza Saffi", latitude: null, longitude: null };
    const event = published("Concerto", "19 dicembre 2026", { place: written });
    const query = queryInTown(TOWN, written);
    expect(query).toEqual({ text: "Piazza Saffi, Forlì", near: { latitude: TOWN.latitude, longitude: TOWN.longitude } });
    const [before] = map(event);
    const [after] = new MunicipiumEventMapper().toImportedEvents(TOWN, [event], new Map([[query!.text, { latitude: 44.2224, longitude: 12.0407 }]]));
    expect(before).toMatchObject({ venueName: null, address: "Forlì", latitude: TOWN.latitude });
    expect(after).toMatchObject({ venueName: "Piazza Saffi", address: "Forlì", latitude: 44.2224, longitude: 12.0407 });
    expect(after.sourceId).toBe(before.sourceId);
  });

  it("does not trust a search answer far from the town", () => {
    const written = { venueName: "Piazza Saffi", address: null, latitude: null, longitude: null };
    const event = published("Concerto", "19 dicembre 2026", { place: written });
    const [mapped] = new MunicipiumEventMapper().toImportedEvents(TOWN, [event], new Map([["Piazza Saffi, Forlì", { latitude: 41.9, longitude: 12.5 }]]));
    expect(mapped).toMatchObject({ venueName: null, latitude: TOWN.latitude });
  });

  it("never carries photos or the municipality's own texts", () => {
    expect(map(published("Amleto", "19 dicembre 2026"))[0]).toMatchObject({ image: null, description: null });
  });

  it("leaves out cancelled events", () => {
    const card = published("ANNULLATO - Concerto", "19 dicembre 2026").card;
    expect(MunicipiumEventMapper.isWorthReading(card)).toBe(false);
  });
});
