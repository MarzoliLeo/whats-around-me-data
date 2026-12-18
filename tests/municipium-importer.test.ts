import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import { HttpError } from "../src/http/http-error";
import type { TextFetcher } from "../src/http/text-fetcher";
import type { Municipality } from "../src/importers/municipium/municipalities";
import { MUNICIPALITIES } from "../src/importers/municipium/municipalities";
import { MunicipiumClient } from "../src/importers/municipium/municipium-client";
import { MunicipiumEventMapper, type PublishedEvent } from "../src/importers/municipium/municipium-event-mapper";
import { MunicipiumImporter } from "../src/importers/municipium/municipium-importer";
import { parseEventList, parseEventPage } from "../src/importers/municipium/municipium-pages";
import { MunicipiumPermission } from "../src/importers/municipium/municipium-permission";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";

const fixture = (name: string) => readFileSync(`tests/fixtures/municipium/${name}.html`, "utf8");

const TOWN: Municipality = { id: "forli", name: "Forlì", website: "https://www.comune.forli.fc.it", latitude: 44.2227, longitude: 12.0413 };
const LICENCE =
  "<p>i dati sono rilasciati con licenza CC-BY 4.0. Gli utenti sono liberi di condividere per qualsiasi fine, anche commerciale.</p>";

/** A website in memory: address → page, or the HTTP status of the error. Remembers what was asked. */
class FakeWebsite implements TextFetcher {
  readonly asked: string[] = [];
  constructor(private readonly pages: Record<string, string | number>) {}
  async get(url: string): Promise<string> {
    const path = url.replace(TOWN.website, "");
    this.asked.push(path);
    const page = this.pages[path] ?? 404;
    if (typeof page === "number") throw new HttpError(url, page);
    return page;
  }
}

const OPEN = { "/robots.txt": "User-agent: *\nAllow: /", "/it/legal_notices": LICENCE, "/it/eventi?page=1": fixture("list") };

function importer(pages: Record<string, string | number>) {
  const website = new FakeWebsite(pages);
  const permission = new MunicipiumPermission(website, "test-agent");
  return { website, importer: new MunicipiumImporter(TOWN, permission, new MunicipiumClient(website), new MunicipiumEventMapper()) };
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
    });
  });
});

describe("MunicipiumEventMapper", () => {
  const place = { venueName: "Teatro Diego Fabbri", address: "Corso Diaz, 47, Forlì", latitude: 44.2204, longitude: 12.0379 };
  const published = (title: string, when: string, page: Partial<PublishedEvent["page"]> = {}): PublishedEvent => ({
    card: { url: `${TOWN.website}/it/eventi/${encodeURIComponent(title)}`, title, when, kind: "Spettacolo teatrale" },
    page: { place, startTime: "21:00", endTime: "23:00", ...page },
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
    expect(wrong).toMatchObject({ ...atTown, venueName: "Teatro Diego Fabbri" });
  });

  it("never carries photos or the municipality's own texts", () => {
    expect(map(published("Amleto", "19 dicembre 2026"))[0]).toMatchObject({ image: null, description: null });
  });

  it("leaves out cancelled events", () => {
    const card = published("ANNULLATO - Concerto", "19 dicembre 2026").card;
    expect(MunicipiumEventMapper.isWorthReading(card)).toBe(false);
  });
});
