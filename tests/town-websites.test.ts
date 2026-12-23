import { parse } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import { HttpError } from "../src/http/http-error";
import type { PatientTextFetcher } from "../src/http/text-fetcher";
import { TownEventMapper } from "../src/importers/town-websites/town-event-mapper";
import { TownWebsiteClient } from "../src/importers/town-websites/town-website-client";
import { termsOf, TownWebsiteImporter } from "../src/importers/town-websites/town-website-importer";
import { PLATFORMS, TOWN_WEBSITES, type TownWebsite } from "../src/importers/town-websites/town-websites";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";
import { WebsitePermission } from "../src/permission/website-permission";
import type { KnownPlaces } from "../src/places/known-places";
import { parsePeriod, parsePeriods } from "../src/text/italian-dates";
import type { RememberedPages } from "../src/town-pages/page-store";
import { PageReader } from "../src/town-pages/page-reader";

const NOW = new Date("2026-12-23T03:00:00Z");
const LICENCE = "<p>rilasciati con licenza CC-BY 4.0. Liberi di condividere per qualsiasi fine, anche commerciale.</p>";
const WEBSITE = "https://www.comune.esempio.it";

/** One website per platform, with the markup of the real ones and invented events. */
const SITES = {
  wordpress: {
    path: "/vivere-il-comune/eventi/",
    list: `<title>Eventi</title>
      ${wordpressCard("mercatino", "Mercatino dell'antico", "<span><strong>16 Gennaio 2027</strong></span><a>Mercatino</a>")}
      ${wordpressCard("coro", "Coro in chiesa", "<b>Manifestazione musicale</b>")}
      ${wordpressCard("vecchio", "Festa d'estate", "<span><strong>1 Agosto 2026</strong></span><a>Festa</a>")}
      ${wordpressCard("sportello", "Sportello energia", "<span><strong>20 Gennaio 2027</strong></span><a>Evento sociale</a>")}
      <div class="card-wrapper"><h3><a href="${WEBSITE}/luoghi/teatro/">Teatro</a></h3></div>`,
    pages: {
      "/vivere-il-comune/eventi/mercatino/": wordpressPage("20270116T090000/20270117T180000", "Libero accesso"),
      "/vivere-il-comune/eventi/coro/": wordpressPage("20261227T170000/20261227T190000", "Biglietto € 5"),
    },
  },
  csi: {
    path: "/vivere-comune/eventi",
    list: `<title>Eventi | Città</title>${csiCard("film", "Un film", "Cinema", "18 Maggio 2027 dalle 09:30 alle 20:00")}${csiCard("mostra", "Ritratti", "Mostra", "dal 9 Ottobre 2026 al 31 Gennaio 2027")}`,
    pages: {
      "/vivere-comune/eventi/film": `<section class="field--name-field-quando"><small>Quando</small><div>18 Maggio 2027 dalle 09:30 alle 20:00</div></section>
        <div class="view-luoghi-evento"><div class="card-body"><h3><a>Cinema Uno</a></h3><p><span class="address-line1">via Verdi, 18</span></p></div></div>
        <section class="field--name-field-costi"><h2>Costo</h2><div>Ingresso gratuito</div></section><script>{"features":[{"lat":45.068,"lon":7.692}]}</script>`,
      "/vivere-comune/eventi/mostra": `<section class="field--name-field-quando"><div>dal 9 Ottobre 2026 al 31 Gennaio 2027</div></section>`,
    },
  },
  siscom: {
    path: "/Eventi",
    list: `<title>Eventi</title>${siscomCard(1, "Befana in piazza", "06/01/2027 - 06/01/2027")}${siscomCard(2, "Tombola", "10/12/2026, 10/01/2027, 17/01/2027")}${siscomCard(3, "Museo aperto", "03/01/2027 - 31/12/2027")}`,
    pages: {
      "/Dettaglionews?IDNews=1": `<span id="Luogo"><h4>Luogo</h4></span><div><a class="card-title">Baita</a><span class="card-text"><b>Indirizzo: </b>Via Alpini, 5</span></div>`,
      "/Dettaglionews?IDNews=2": "<p>Senza luogo</p>",
      "/Dettaglionews?IDNews=3": "<p>Senza luogo</p>",
    },
  },
  kibernetes: {
    path: "/home/vivere/eventi.html",
    list: `<title>Eventi</title><div class="cmp-list-card-img"><div class="card-calendar"><span>27</span> <span>dicembre</span> <span>2026</span></div><div class="card-calendar"><span>27</span> <span>dicembre</span> <span>2026</span></div>
      <div class="category-top"><a>Evento culturale</a></div><h3><a href="/eventi/Concerto.html">Concerto di Natale</a></h3></div>`,
    pages: {
      "/eventi/Concerto.html": `<main><div class="card-body"><h5><a href="/home/vivere/luoghi/L1.html">Auditorium</a></h5><div class="card-title">Via Roma, 1</div></div><a href="https://www.google.com/maps/search/?api=1&query=45.07,7.69">Mappa</a>
        <div class="point-list"><h3 class="card-title">20:30 - Inizio evento</h3></div><article id="_event_costo"><h4>Costo</h4><p>gratuito</p></article></main>`,
    },
  },
};
type Platform = keyof typeof SITES;

function wordpressCard(id: string, title: string, top: string) {
  return `<div class="card-wrapper"><div class="card-calendar">16 Gennaio</div><div class="category-top">${top}</div><h3><a href="${WEBSITE}/vivere-il-comune/eventi/${id}/">${title}</a></h3></div>`;
}
function wordpressPage(dates: string, cost: string) {
  return `<style>.x{}</style><article id="luogo"><h3 class="card-title">Piazza Cairoli</h3><div class="card-text"><p>Ulteriori dettagli</p></div></article>
    <div class="point-list"><h3 class="card-title">17:00 - Inizio evento</h3></div><div class="point-list"><h3 class="card-title">19:00 - Fine evento</h3></div>
    <a href="https://calendar.google.com/calendar/r/eventedit?text=x&dates=${dates}">Aggiungi</a><article id="costi"><h2>Costi</h2><p>${cost}</p></article>
    <script>L.marker([45.071, 7.691, { title: 'Piazza' }</script>`;
}
function csiCard(id: string, title: string, kind: string, when: string) {
  return `<div class="node--type-evento"><section class="field--name-field-tipo-evento"><div>${kind}</div></section><section class="field--name-field-quando"><small>Quando</small><div>${when}</div></section><h3><a href="/vivere-comune/eventi/${id}">${title}</a></h3></div>`;
}
function siscomCard(id: number, title: string, when: string) {
  return `<div class="DINAMICOROUTINDELMODULO"><div class="category-top"><a href="Eventi?idCat=1">Evento culturale</a><span class="data">${when}</span></div><a href="Dettaglionews?IDNews=${id}"><h3 class='card-title'>${title}</h3></a></div>`;
}

class FakeWebsite implements PatientTextFetcher {
  readonly asked: string[] = [];
  constructor(private readonly pages: Record<string, string>) {}
  waitAtLeast(): void {}
  async get(url: string): Promise<string> {
    const path = url.replace(WEBSITE, "");
    this.asked.push(path);
    if (this.pages[path] === undefined) throw new HttpError(url, 404);
    return this.pages[path];
  }
}

const NO_PLACES: KnownPlaces = { find: async () => undefined, ask: async () => {}, wanted: async () => [], remember: async () => {} };

function importerOf(platform: Platform, changes: Record<string, string> = {}, maxOpened?: number) {
  const { path, list, pages } = SITES[platform];
  const listPages = PLATFORMS[platform].pagedList ? { [`${path}?page=0`]: list, [`${path}?page=1`]: "<title>Eventi</title>" } : { [path]: list };
  const website = new FakeWebsite({ "/robots.txt": "User-agent: *\nAllow: /", "/note-legali": LICENCE, ...listPages, ...pages, ...changes });
  const town: TownWebsite = { id: "piedmont-esempio", name: "Esempio", platform, website: WEBSITE, eventsPath: path, legalNotesPath: "/note-legali", latitude: 45.07, longitude: 7.69 };
  let saved: RememberedPages = {};
  const store = { load: async () => saved, save: async (_: string, all: RememberedPages) => void (saved = all) };
  const client = new TownWebsiteClient(website, PLATFORMS[platform]);
  const run = () =>
    new TownWebsiteImporter(town, new WebsitePermission(website, "test-agent", termsOf(town)), PLATFORMS[platform], client, new PageReader(client, store, () => NOW.getTime(), maxOpened), new TownEventMapper(), NO_PLACES, () => NOW).run();
  return { website, run };
}

describe("each platform", () => {
  it.each(Object.keys(SITES) as Platform[])("%s gives events the app accepts", async (platform) => {
    const events = await importerOf(platform).run();
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) expect(importedEventSchema.safeParse(event).success).toBe(true);
  });

  it("reads WordPress: the last day and the year come from the page, past events and help desks are never opened", async () => {
    const { website, run } = importerOf("wordpress");
    const [market, choir] = await run();
    expect(market).toMatchObject({ title: "Mercatino dell'antico", category: "fair", firstDay: "2027-01-16", lastDay: "2027-01-17", openingHours: null, venueName: "Piazza Cairoli", address: null, latitude: 45.071 });
    expect(choir).toMatchObject({ category: "music", firstDay: "2026-12-27", lastDay: "2026-12-27", openingHours: "17:00–19:00", admission: { kind: "paid" } });
    expect(website.asked.filter((path) => /vecchio|sportello|luoghi/.test(path))).toEqual([]);
  });

  it("reads CSI: the list goes on until a page has nothing to come", async () => {
    const { website, run } = importerOf("csi");
    const [film, exhibition] = await run();
    expect(film).toMatchObject({ category: "film", firstDay: "2027-05-18", openingHours: "09:30–20:00", venueName: "Cinema Uno", latitude: 45.068, admission: { kind: "free" }, url: `${WEBSITE}/vivere-comune/eventi/film` });
    expect(exhibition).toMatchObject({ category: "art", firstDay: "2026-10-09", lastDay: "2027-01-31", venueName: null });
    expect(website.asked).toContain("/vivere-comune/eventi?page=1");
  });

  it("reads Siscom: single evenings stay single, and a whole year is not an event", async () => {
    const events = await importerOf("siscom").run();
    expect(events.map(({ title, days, firstDay }) => [title, firstDay, days])).toEqual([
      ["Befana in piazza", "2027-01-06", []],
      ["Tombola", "2027-01-10", ["2027-01-10", "2027-01-17"]],
    ]);
  });

  it("reads Kibernetes: only the start when no end is given", async () => {
    expect(await importerOf("kibernetes").run()).toMatchObject([
      { title: "Concerto di Natale", category: "music", firstDay: "2026-12-27", openingHours: "20:30", venueName: "Auditorium", address: "Via Roma, 1", latitude: 45.07, admission: { kind: "free" } },
    ]);
  });

  it("gives no hours when the page has the whole day instead", async () => {
    const page = SITES.wordpress.pages["/vivere-il-comune/eventi/coro/"].replace("17:00 -", "01:00 -").replace("19:00 -", "23:00 -");
    const [, choir] = await importerOf("wordpress", { "/vivere-il-comune/eventi/coro/": page }).run();
    expect(choir.openingHours).toBeNull();
  });

  it.each(Object.keys(SITES) as Platform[])("%s stops when the page is no longer a list of events", (platform) => {
    expect(() => PLATFORMS[platform].readList(parse("<title>Manutenzione</title>"))).toThrow("unknown layout");
    expect(PLATFORMS[platform].readList(parse("<title>Eventi - Comune</title>"))).toEqual([]);
  });
});

describe("respect for the websites", () => {
  it("reads nothing without the licence, commercial use included", async () => {
    const { website, run } = importerOf("siscom", { "/note-legali": LICENCE.replace(", anche commerciale", "") });
    await expect(run()).rejects.toBeInstanceOf(PermissionDeniedError);
    expect(website.asked).toEqual(["/robots.txt", "/note-legali"]);
  });

  it("opens only some pages each night and finishes the night after", async () => {
    const { run } = importerOf("wordpress", {}, 1);
    expect(await run()).toHaveLength(1);
    expect(await run()).toHaveLength(2);
  });
});

describe("Italian dates", () => {
  it.each([
    ["dal 9 al 10 Gennaio 2027", "2027-01-09", "2027-01-10"],
    ["dal 28 Dicembre al 3 Gennaio 2027", "2026-12-28", "2027-01-03"],
    ["dall'8 all'11 marzo 2027", "2027-03-08", "2027-03-11"],
    ["dal 4 Dicembre 2026 al 12 Gennaio 2027", "2026-12-04", "2027-01-12"],
    ["09/01/2027 - 10/01/2027", "2027-01-09", "2027-01-10"],
    ["31 Dicembre 2026 - 1 Gennaio 2027", "2026-12-31", "2027-01-01"],
  ])("understands %s", (text, firstDay, lastDay) => {
    expect(parsePeriod(text)).toEqual({ firstDay, lastDay });
  });

  it("does not read a wrong date", () => {
    expect(parsePeriod("10/13/2027")).toBeNull();
    expect(parsePeriods("04/01/2027, 01/02/2027")).toHaveLength(2);
  });
});

describe("the list of towns", () => {
  it("has one entry per town, with an https website and its paths", () => {
    expect(new Set(TOWN_WEBSITES.map(({ id }) => id)).size).toBe(TOWN_WEBSITES.length);
    for (const { website, eventsPath, legalNotesPath, platform } of TOWN_WEBSITES) {
      expect(new URL(website).origin).toBe(website);
      expect(eventsPath.startsWith("/") && legalNotesPath.startsWith("/")).toBe(true);
      expect(PLATFORMS[platform]).toBeDefined();
    }
  });
});
