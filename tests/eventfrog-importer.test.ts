import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import type { PatientTextFetcher, TextFetcher } from "../src/http/text-fetcher";
import { EventfrogClient } from "../src/importers/eventfrog/eventfrog-client";
import { EventfrogEventMapper } from "../src/importers/eventfrog/eventfrog-event-mapper";
import { EVENTFROG_TERMS, EventfrogImporter, REST_OF_SWITZERLAND, TICINO } from "../src/importers/eventfrog/eventfrog-importer";
import { periodOf } from "../src/text/event-schedule";
import type { EventfrogEvent, EventfrogLocation } from "../src/importers/eventfrog/eventfrog-types";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";
import { WebsitePermission } from "../src/permission/website-permission";

// Invented events in the shape of the API: its terms do not let its data be passed on, and this repository is public.

const TERMS = `<p>… zu nutzen und auf seiner Webseite wiederzugeben. … dürfen ausschliesslich im Zusammenhang und zur Ankündigung des entsprechenden Events genutzt werden.</p>`;

const LUGANO: EventfrogLocation = { id: "1", title: { de: "Via Prova 1", en: null }, addressLine: "Via Prova 1", zip: "6900", city: "Lugano", lat: 46.005, lng: 8.956 };
// The word "null" for a missing street comes from Eventfrog.
const ANDERMATT: EventfrogLocation = { ...LUGANO, id: "2", addressLine: "6490, null", zip: "6490", city: "Andermatt" };
const RUBRICS = [{ id: 908, parentId: 0 }, { id: 80, parentId: 908 }, { id: 918, parentId: 0 }, { id: 245, parentId: 918 }, { id: 902, parentId: 0 }, { id: 11, parentId: 902 }];

let nextId = 100;
const event = (fields: Partial<EventfrogEvent>): EventfrogEvent => ({
  id: String(nextId++),
  rubricId: 80,
  title: { de: null, en: "Concerto di prova", fr: null },
  url: "https://eventfrog.ch/en/p/concerts/prova-1.html",
  begin: "2027-02-26T19:30:00+01:00",
  end: "2027-02-26T23:00:00+01:00",
  cancelled: false,
  visible: true,
  published: true,
  locationIds: ["1"],
  shortDescription: { de: null, en: "In breve", fr: null },
  descriptionAsHTML: { de: null, en: "<p>Una serata &egrave; una serata.</p>", fr: null },
  ...fields,
});

class FakeEventfrog implements PatientTextFetcher {
  readonly asked: URL[] = [];
  constructor(private readonly events: EventfrogEvent[], private readonly totals: number[] = []) {}
  waitAtLeast(): void {}
  async get(address: string): Promise<string> {
    const url = new URL(address);
    if (url.pathname === "/robots.txt") return "User-agent: *\nAllow: /";
    if (url.pathname === EVENTFROG_TERMS.legalNotesPath) return TERMS;
    this.asked.push(url);
    if (url.pathname.endsWith("/rubrics")) return JSON.stringify({ rubrics: RUBRICS });
    if (url.pathname.endsWith("/locations")) return JSON.stringify({ locations: [LUGANO, ANDERMATT].filter(({ id }) => url.searchParams.getAll("id").includes(id)) });
    const start = (Number(url.searchParams.get("page")) - 1) * 100;
    return JSON.stringify({ totalNumberOfResources: this.totals.shift() ?? this.events.length, events: this.events.slice(start, start + 100) });
  }
}

async function run(events: EventfrogEvent[], part = TICINO, http = new FakeEventfrog(events)) {
  const imported = await new EventfrogImporter(part, new WebsitePermission(http, "test-agent", EVENTFROG_TERMS), new EventfrogClient(http), new EventfrogEventMapper(part.covers)).run();
  for (const one of imported) importedEventSchema.parse(one);
  return imported;
}

describe("Eventfrog", () => {
  it("reads texts, place, hours and whether one pays", async () => {
    const [concert] = await run([event({ lowestTicketPrice: 10, locationAlias: { de: "Sala Prova", en: null } })]);
    expect(concert).toMatchObject({
      sourceId: "concerto-di-prova--1",
      title: "Concerto di prova",
      description: "Una serata è una serata.",
      category: "music",
      firstDay: "2027-02-26",
      openingHours: "19:30–23:00",
      venueName: "Sala Prova",
      address: "Via Prova 1, Lugano",
      admission: { kind: "paid", prices: null },
      image: null,
    });
  });

  it("puts the evenings of the same event together, with the hours only when they never change", async () => {
    const later = event({ begin: "2027-03-01T19:30:00+01:00", end: "2027-03-01T23:00:00+01:00" });
    const [series, ...others] = await run([later, event({})]);
    expect(others).toEqual([]);
    expect(series).toMatchObject({ days: ["2027-02-26", "2027-03-01"], openingHours: "19:30–23:00" });
    const [changing] = await run([event({}), { ...later, begin: "2027-03-01T17:00:00+01:00" }]);
    expect(changing.openingHours).toBeNull();
  });

  it("leaves out phone games to play any day, cancelled or hidden events, other cantons and online events", async () => {
    const game = { rubricId: 11, begin: "2027-01-02T00:00:00+01:00", end: "2027-01-02T23:59:00+01:00" };
    const imported = await run([
      event(game),
      event({ cancelled: true }),
      event({ visible: false }),
      event({ locationIds: ["2"] }),
      event({ locationIds: [] }),
      event({ title: { en: "Torneo di carte" }, rubricId: 11 }),
    ]);
    expect(imported.map(({ title }) => title)).toEqual(["Torneo di carte"]);
  });

  it("keeps apart titles without Latin letters", async () => {
    expect(await run([event({ title: { de: "Концерт" } }), event({ title: { de: "Выставка" } })])).toHaveLength(2);
  });

  it("chooses the category from the rubric, and from its main one", async () => {
    const [wine, unknown] = await run([event({ title: { de: "Festa del vino" }, rubricId: 245 }), event({ title: { de: "Altro" }, rubricId: 5555 })]);
    expect([wine.category, unknown.category]).toEqual(["food-festival", "other"]);
  });

  it("says nothing about the price when the cheapest ticket costs nothing", async () => {
    const [free] = await run([event({ lowestTicketPrice: 0 })]);
    expect(free.admission).toBeNull();
  });

  it("reads the rest of Switzerland apart: what people go out for in the next two months, without Ticino", async () => {
    const http = new FakeEventfrog([event({}), event({ title: { de: "Dorffest" }, rubricId: 245, locationIds: ["2"] })]);
    expect((await run([], REST_OF_SWITZERLAND, http)).map(({ title, address }) => [title, address])).toEqual([["Dorffest", "6490, Andermatt"]]);
    const [list] = http.asked.filter(({ pathname }) => pathname.endsWith("/events"));
    expect(list.searchParams.getAll("rubId")).toEqual(["908", "80", "918", "245"]);
    expect(list.searchParams.get("to")).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(list.searchParams.has("lat")).toBe(false);
  });

  it("keeps the parts together under 30 requests a minute", () => {
    expect(60_000 / TICINO.pauseMs + 60_000 / REST_OF_SWITZERLAND.pauseMs).toBeLessThanOrEqual(30);
  });

  it("stops when the terms change", async () => {
    const http = new FakeEventfrog([event({})]);
    const changed: TextFetcher = { get: (url) => (url.endsWith("agb.html") ? Promise.resolve("<p>Neue Bedingungen</p>") : http.get(url)) };
    const permission = new WebsitePermission({ ...changed, waitAtLeast() {} }, "test-agent", EVENTFROG_TERMS);
    await expect(new EventfrogImporter(TICINO, permission, new EventfrogClient(http), new EventfrogEventMapper(TICINO.covers)).run()).rejects.toThrow(PermissionDeniedError);
    expect(http.asked).toEqual([]);
  });
});

describe("EventfrogClient", () => {
  const search = TICINO.search();
  const many = Array.from({ length: 150 }, () => event({}));

  it("reads every page", async () => {
    expect((await new EventfrogClient(new FakeEventfrog(many)).read(search)).events).toHaveLength(150);
  });

  it("starts again when the list changes while it is read, and gives up if it never stops", async () => {
    const once = new FakeEventfrog(many, [151, 150]);
    expect((await new EventfrogClient(once).read(search)).events).toHaveLength(150);
    const always = new FakeEventfrog(many, [150, 149, 148, 147, 146, 145]);
    await expect(new EventfrogClient(always).read(search)).rejects.toThrow(/kept changing/);
  });
});

describe("periodOf", () => {
  it.each([
    ["a concert that ends at midnight", "2027-02-26T19:30", "2027-02-27T00:00", { firstDay: "2027-02-26", lastDay: "2027-02-26", hours: "19:30–00:00" }],
    ["a party until the morning", "2027-03-06T23:00", "2027-03-07T06:00", { firstDay: "2027-03-06", lastDay: "2027-03-06", hours: "23:00–06:00" }],
    ["several days", "2027-01-21T18:00", "2027-01-24T16:00", { firstDay: "2027-01-21", lastDay: "2027-01-24", hours: null }],
    ["days without hours", "2027-03-27T00:00", "2027-03-28T00:00", { firstDay: "2027-03-27", lastDay: "2027-03-28", hours: null }],
    ["no end", "2027-05-16T11:00", undefined, { firstDay: "2027-05-16", lastDay: "2027-05-16", hours: "11:00" }],
  ])("%s", (_name, begin, end, expected) => expect(periodOf({ begin, end })).toEqual(expected));
});
