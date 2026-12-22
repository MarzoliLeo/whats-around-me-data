import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import type { PatientTextFetcher } from "../src/http/text-fetcher";
import { HubEventMapper } from "../src/importers/open-data-hub/hub-event-mapper";
import { OpenDataHubClient } from "../src/importers/open-data-hub/open-data-hub-client";
import { OPEN_DATA_HUB_TERMS, OpenDataHubImporter } from "../src/importers/open-data-hub/open-data-hub-importer";
import type { HubEvent, HubEventDate } from "../src/importers/open-data-hub/open-data-hub-types";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";
import { WebsitePermission } from "../src/permission/website-permission";

const TODAY = "2026-12-22";
const on = (day: string, fields: Partial<HubEventDate> = {}): HubEventDate => ({ From: `${day}T00:00:00`, To: `${day}T00:00:00`, Begin: "18:00:00", End: "01:00:00", Cancelled: "0", ...fields });
const EVENT: HubEvent = {
  Id: "DAB33CB770284CBEB8F6267745675C54",
  Detail: { it: { Title: "Concerto in piazza" }, de: { Title: "Platzkonzert" }, en: { Title: "Concert in the square" } },
  EventDate: [on("2027-07-09")],
  GpsInfo: [{ Latitude: 46.73, Longitude: 12.28 }],
  ContactInfos: { it: { Address: "Piazza del Magistrato", City: "San Candido" }, de: { Address: "Pflegplatz", City: "Innichen" } },
  LicenseInfo: { License: "CC0", ClosedData: false },
};

function map(fields: Partial<HubEvent>) {
  const event = new HubEventMapper().toImportedEvent({ ...EVENT, ...fields }, TODAY);
  if (event) importedEventSchema.parse(event);
  return event;
}

describe("HubEventMapper", () => {
  it("translates an event, with its page in the calendar of South Tyrol", () => {
    expect(map({})).toMatchObject({
      sourceId: "dab33cb770284cbeb8f6267745675c54",
      title: "Concerto in piazza",
      category: "music",
      firstDay: "2027-07-09",
      days: [],
      openingHours: "18:00–01:00",
      address: "Piazza del Magistrato, San Candido",
      latitude: 46.73,
      url: "https://mysuedtirol.info/it/eventi?eventid=DAB33CB770284CBEB8F6267745675C54",
      translations: { en: { title: "Concert in the square", url: "https://mysuedtirol.info/en/events?eventid=DAB33CB770284CBEB8F6267745675C54" } },
    });
  });

  it("prefers the event's own page", () => {
    expect(map({ EventUrls: [{ Url: { it: "https://example.org/it", en: "not a link" } }] })?.url).toBe("https://example.org/it");
    expect(map({ EventUrls: [{ Url: { it: "www.example.org" } }] })?.url).toContain("mysuedtirol.info");
  });

  it("keeps the days to come, without the cancelled ones and the doubles", () => {
    const EventDate = [on("2026-07-01"), on("2027-01-03"), on("2027-01-03"), on("2027-01-10"), on("2027-01-17", { Cancelled: "1" })];
    expect(map({ EventDate })).toMatchObject({ firstDay: "2027-01-03", lastDay: "2027-01-10", days: ["2027-01-03", "2027-01-10"] });
  });

  it("gives no hours when nobody wrote them, or when they change", () => {
    expect(map({ EventDate: [on("2027-01-03", { Begin: "00:00:00", End: "23:59:00" })] })?.openingHours).toBeNull();
    expect(map({ EventDate: [on("2027-01-03"), on("2027-01-04", { Begin: "10:00:00" })] })?.openingHours).toBeNull();
  });

  it("uses the German title when there is no Italian one, and never an empty one", () => {
    expect(map({ Detail: { it: { Title: "..." }, de: { Title: "Dorffest" } } })).toMatchObject({ title: "Dorffest", category: "celebration", translations: { en: { title: null } } });
    expect(map({ Detail: { it: { Title: "MOSTRA" } } })).toBeNull();
  });

  it.each<[string, Partial<HubEvent>]>([
    ["data that are not open", { LicenseInfo: { License: "CC0", ClosedData: true } }],
    ["another licence", { LicenseInfo: { License: "Proprietary" } }],
    ["an event without a place on the map", { GpsInfo: undefined }],
    ["an event already over", { EventDate: [on("2026-12-21")] }],
    ["a bus", { Detail: { it: { Title: "Skibus gratuito per il Corno del Renon" } } }],
    ["something always on offer", { Detail: { it: { Title: "Uscite con i pony" } }, EventDate: [on("2027-01-01", { To: "2027-06-30T00:00:00" })] }],
  ])("leaves out %s", (_name, fields) => expect(map(fields)).toBeNull());

  it("keeps a long exhibition", () => {
    expect(map({ Detail: { it: { Title: "Mostra di sculture" } }, EventDate: [on("2027-01-01", { To: "2027-06-30T00:00:00" })] })).toMatchObject({ category: "art", days: [] });
  });
});

describe("OpenDataHubImporter", () => {
  class FakeHub implements PatientTextFetcher {
    readonly asked: URL[] = [];
    constructor(private readonly licence: string) {}
    waitAtLeast(): void {}
    async get(address: string): Promise<string> {
      const url = new URL(address);
      if (url.pathname === "/robots.txt") return "";
      if (url.pathname === OPEN_DATA_HUB_TERMS.legalNotesPath) return this.licence;
      this.asked.push(url);
      const page = Number(url.searchParams.get("pagenumber"));
      return JSON.stringify({ TotalPages: 2, Items: [{ ...EVENT, Id: `EVENT${page}`, EventDate: [on("2099-01-01")] }] });
    }
  }
  const run = (http: FakeHub) => new OpenDataHubImporter(new WebsitePermission(http, "test-agent", OPEN_DATA_HUB_TERMS), new OpenDataHubClient(http), new HubEventMapper()).run();

  it("reads every page", async () => {
    const http = new FakeHub("<strong>CC0</strong>: The data is in the public domain and can be freely reused without restrictions.");
    expect((await run(http)).map(({ sourceId }) => sourceId)).toEqual(["event1", "event2"]);
    expect(http.asked).toHaveLength(2);
  });

  it("reads nothing when the licence changes", async () => {
    const http = new FakeHub("Proprietary");
    await expect(run(http)).rejects.toThrow(PermissionDeniedError);
    expect(http.asked).toEqual([]);
  });
});
