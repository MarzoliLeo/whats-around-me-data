import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import type { PatientTextFetcher } from "../src/http/text-fetcher";
import { OpenCityClient } from "../src/importers/opencity/opencity-client";
import { OpenCityEventMapper } from "../src/importers/opencity/opencity-event-mapper";
import { OPENCITY_TERMS, OpenCityImporter } from "../src/importers/opencity/opencity-importer";
import { OPENCITY_TOWNS, type OpenCityTown } from "../src/importers/opencity/opencity-towns";
import type { OpenCityEvent, OwnEvent, SharedEvent } from "../src/importers/opencity/opencity-types";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";
import { WebsitePermission } from "../src/permission/website-permission";
import type { Coordinates, KnownPlaces, PlaceQuery } from "../src/places/known-places";

const TOWN: OpenCityTown = { id: "trentino-arco", name: "Arco", website: "https://www.comune.arco.tn.it", latitude: 45.918, longitude: 10.886 };
const TODAY = "2026-12-22";
const LICENCE = "<p>rilasciati con licenza CC-BY 4.0. Gli utenti sono liberi di condividere per qualsiasi fine, anche commerciale.</p>";
/** As the platform writes it: the API is closed, but its open data part is open. */
const ROBOTS = "User-agent: *\nAllow: /api/opendata/v2/\nDisallow: /api/";

const evening = (day: string, start = "20:30", end = "22:30") => ({ start: `${day}T${start}:00+01:00`, end: `${day}T${end}:00+01:00` });
let nextId = 1;
const event = (fields: Partial<OwnEvent & SharedEvent>): OpenCityEvent => ({
  metadata: { remoteId: `id${nextId++}` },
  data: {
    "ita-IT": {
      event_title: "Concerto di Natale",
      time_interval: { events: [evening("2026-12-24")] },
      has_public_event_typology: ["Evento culturale"],
      geo: { latitude: 45.9172, longitude: 10.8866, address: "Via Segantini 9 38062 Arco" },
      takes_place_in: [{ name: { "ita-IT": "Collegiata" } }],
      ...fields,
    },
  },
});

function map(events: OpenCityEvent[], located = new Map<string, Coordinates | null>()) {
  const imported = new OpenCityEventMapper().toImportedEvents(TOWN, events, located, TODAY);
  for (const one of imported) importedEventSchema.parse(one);
  return imported;
}

describe("OpenCityEventMapper", () => {
  it("reads title, day, hours and place, and links the event's page", () => {
    const own = event({});
    expect(map([own])).toMatchObject([
      {
        sourceId: "concerto-di-natale--collegiata",
        title: "Concerto di Natale",
        description: null,
        category: "music",
        firstDay: "2026-12-24",
        lastDay: "2026-12-24",
        openingHours: "20:30–22:30",
        venueName: "Collegiata",
        address: "Via Segantini 9 38062 Arco",
        latitude: 45.9172,
        image: null,
        url: `https://www.comune.arco.tn.it/openpa/object/${own.metadata.remoteId}`,
      },
    ]);
  });

  it("reads the events shared from the calendar of the area", () => {
    const [shared] = map([
      event({
        virtual_has_public_event_typology: [{ name: "Spettacolo teatrale" }],
        virtual_takes_place_in: [{ name: "Teatro Zandonai", address: "Corso Bettini, 78", latitude: "45.893115", longitude: "11.043454" }],
      }),
    ]);
    expect(shared).toMatchObject({ category: "theatre", venueName: "Teatro Zandonai", latitude: 45.893115 });
  });

  it("puts together the evenings of the same event, and leaves out those already over", () => {
    const [series, ...others] = map([
      event({ time_interval: { events: [evening("2026-12-01"), evening("2026-12-28")] } }),
      event({ time_interval: { events: [evening("2027-01-04")] } }),
    ]);
    expect(others).toEqual([]);
    expect(series).toMatchObject({ days: ["2026-12-28", "2027-01-04"], firstDay: "2026-12-28", openingHours: "20:30–22:30" });
  });

  it("leaves out meetings, classes, cancelled events and seasons without their days", () => {
    const season = { start: "2026-10-15T14:30:00+02:00", end: "2027-05-20T16:00:00+02:00" };
    expect(
      map([
        event({ has_public_event_typology: ["Convegno / Conferenza"] }),
        event({ event_title: "Corso di maglia" }),
        event({ event_title: "Concerto annullato" }),
        event({ event_title: "Libri d'argento", time_interval: { events: [season] } }),
        event({ time_interval: null }),
      ]),
    ).toEqual([]);
    expect(map([event({ event_title: "Mostra di presepi", time_interval: { events: [season] } })])).toHaveLength(1);
  });

  it("gives only the start when the end was invented to fill in the form", () => {
    expect(map([event({ time_interval: { events: [evening("2026-12-24", "18:00", "18:01")] } })])[0].openingHours).toBe("18:00");
  });

  it("says free or paid from the words about the cost, before the tick", () => {
    const admission = (fields: Partial<OwnEvent>) => map([event(fields)])[0].admission;
    expect(admission({ is_accessible_for_free: 1 })).toEqual({ kind: "free", prices: null });
    expect(admission({ is_accessible_for_free: 1, cost_notes: "<p>Biglietto intero 10 euro</p>" })).toEqual({ kind: "paid", prices: null });
    expect(admission({ is_accessible_for_free: 0 })).toBeNull();
  });

  it("never takes the middle of the town for the place", () => {
    const onlyTown = event({ geo: { latitude: 45.918, longitude: 10.886, address: "38062 Arco (TN)" } });
    expect(OpenCityEventMapper.queriesFor(TOWN, [onlyTown], TODAY).map(({ text }) => text)).toEqual(["Collegiata, Arco"]);
    expect(map([onlyTown])[0]).toMatchObject({ venueName: null, address: "Arco" });
    expect(map([onlyTown], new Map([["Collegiata, Arco", { latitude: 45.92, longitude: 10.88 }]]))[0]).toMatchObject({ venueName: "Collegiata", latitude: 45.92 });
    expect(map([event({ geo: { latitude: 0, longitude: 0 }, takes_place_in: null })])[0]).toMatchObject({ venueName: null, address: "Arco" });
  });
});

/** A municipal website in memory. */
class FakeWebsite implements PatientTextFetcher {
  readonly asked: string[] = [];
  constructor(private readonly events: OpenCityEvent[], private readonly notes = LICENCE) {}
  waitAtLeast(): void {}
  async get(address: string): Promise<string> {
    const { pathname } = new URL(address);
    if (pathname === "/robots.txt") return ROBOTS;
    if (pathname === OPENCITY_TERMS.legalNotesPath) return this.notes;
    const query = decodeURIComponent(pathname.slice(OpenCityClient.SEARCH_PATH.length));
    this.asked.push(query);
    const offset = Number(query.match(/offset (\d+)$/)![1]);
    return JSON.stringify({ totalCount: this.events.length, searchHits: this.events.slice(offset, offset + 100) });
  }
}

describe("OpenCityImporter", () => {
  const places: KnownPlaces & { asked: PlaceQuery[] } = {
    asked: [],
    find: async () => undefined,
    async ask(query) {
      this.asked.push(query);
    },
    wanted: async () => [],
    remember: async () => {},
  };
  const importer = (http: FakeWebsite) =>
    new OpenCityImporter(TOWN, new WebsitePermission(http, "test-agent", OPENCITY_TERMS), new OpenCityClient(http), new OpenCityEventMapper(), places);

  it("reads every page of the list", async () => {
    const later = { events: [evening("2099-01-01")] };
    const http = new FakeWebsite(Array.from({ length: 130 }, (_, index) => event({ event_title: `Concerto ${index}`, time_interval: later })));
    expect(await importer(http).run()).toHaveLength(130);
    expect(http.asked).toHaveLength(2);
  });

  it("reads nothing when the licence is gone", async () => {
    const http = new FakeWebsite([event({})], "<p>Tutti i diritti riservati</p>");
    await expect(importer(http).run()).rejects.toThrow(PermissionDeniedError);
    expect(http.asked).toEqual([]);
  });
});

it("gives every town a name of its own, short enough for the app", () => {
  const names = OPENCITY_TOWNS.map(({ id }) => `opencity-${id}`);
  expect(new Set(names).size).toBe(names.length);
  expect(names.filter((name) => name.length > 60 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name))).toEqual([]);
});
