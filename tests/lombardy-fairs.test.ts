import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import type { PatientTextFetcher } from "../src/http/text-fetcher";
import { LombardyFairMapper } from "../src/importers/lombardy-fairs/lombardy-fair-mapper";
import { LombardyFairsClient, type LombardyFair } from "../src/importers/lombardy-fairs/lombardy-fairs-client";
import { LOMBARDY_TERMS, LombardyFairsImporter } from "../src/importers/lombardy-fairs/lombardy-fairs-importer";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";
import { WebsitePermission } from "../src/permission/website-permission";

const FAIR: LombardyFair = {
  id: "1", denom: "SAGRA DELLA ZUCCA", tipo: "Sagra", n_ediz: "12", descriz: "Cucina tipica",
  data_in: "2027-10-10T00:00:00.000", data_fine: "2027-10-10T00:00:00.000", ora_in: "09:00", ora_fine: "18:30",
  anno: "2027", istat: "018061", comune: "DORNO", toponimo: "PIAZZA", indirizzo: "BONACOSSA", civico: "27020", cap: "27020",
  geo_x: "8.95", geo_y: "45.15", url_programma: { url: "https://www.procedimenti.servizirl.it/sagre/public/programma/1" },
};
const map = (...fairs: Partial<LombardyFair>[]) => new LombardyFairMapper().toImportedEvents(fairs.map((fair) => ({ ...FAIR, ...fair })));

describe("LombardyFairMapper", () => {
  it("translates a line into a valid event", () => {
    const [event] = map({});
    expect(event).toMatchObject({
      sourceId: "2027-018061-sagra-della-zucca", title: "Sagra della Zucca", category: "food-festival", firstDay: "2027-10-10", lastDay: "2027-10-10",
      days: [], openingHours: "09:00–18:30", address: "Piazza Bonacossa, Dorno", latitude: 45.15, longitude: 8.95, edition: 12,
    });
    expect(importedEventSchema.safeParse(event).success).toBe(true);
  });

  it("joins the lines of the same fair into one event on several days", () => {
    const day = (date: string) => ({ data_in: `${date}T00:00:00.000`, data_fine: `${date}T00:00:00.000` });
    const events = map(day("2027-03-07"), day("2027-01-24"), day("2027-02-07"));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ firstDay: "2027-01-24", lastDay: "2027-03-07", days: ["2027-01-24", "2027-02-07", "2027-03-07"] });
  });

  it("leaves out the seasons, whose real days are not published", () => {
    expect(map({ data_in: "2027-03-01T00:00:00.000", data_fine: "2027-12-31T00:00:00.000" })).toEqual([]);
  });

  it.each([
    ["a period, where the times are not opening hours", { data_fine: "2027-10-12T00:00:00.000" }, null],
    ["no time written", { ora_in: "00:00", ora_fine: "23:59" }, null],
    ["only the start", { ora_fine: "23:59" }, "09:00"],
  ])("gives the hours: %s", (_, fair, hours) => expect(map(fair)[0].openingHours).toBe(hours));

  it.each([
    [{ toponimo: "VIA", indirizzo: "ITALIA", civico: "13" }, "Via Italia 13, Dorno"],
    [{ toponimo: "VIA", indirizzo: "AREA FESTE DI VIA ALDO MORO" }, "Area Feste di Via Aldo Moro, Dorno"],
    [{ toponimo: "VIA", indirizzo: "PAPA GIOVANNI XXIII" }, "Via Papa Giovanni XXIII, Dorno"],
    [{ toponimo: "ZONA", indirizzo: "DA DESTINARE" }, "Dorno"],
    [{ toponimo: "VIA", indirizzo: "DIVERSE VIE CITTADINE" }, "Dorno"],
  ])("reads the place %j", (fair, address) => expect(map(fair)[0].address).toBe(address));

  it("puts back the characters the register loses", () => {
    expect(map({ denom: "SPIEDO DI SANT¿ANDREA", descriz: "L¿evento ¿ TER" })[0]).toMatchObject({ title: "Spiedo di Sant'Andrea", description: "L'evento – TER" });
  });

  it("drops a description that repeats the title, and an edition that is a year", () => {
    expect(map({ descriz: "Sagra della zucca", n_ediz: "2027" })[0]).toMatchObject({ description: null, edition: null });
  });

  it.each([
    [{ denom: "TORNEO DI CALCIO" }, "sport"],
    [{ denom: "FIERA DI SAN MARCO", tipo: "Fiera" as const }, "fair"],
    [{ denom: "FESTA PATRONALE" }, "celebration"],
  ])("chooses the category of %j", (fair, category) => expect(map(fair)[0].category).toBe(category));
});

describe("LombardyFairsImporter", () => {
  const importer = (licence: string) => {
    const asked: string[] = [];
    const portal: PatientTextFetcher = {
      waitAtLeast() {},
      async get(url) {
        asked.push(url);
        if (url.endsWith("/robots.txt")) return "User-agent: *\nCrawl-delay: 1\nDisallow: /*/browse?*&q=";
        return url.includes("/api/views/") ? JSON.stringify({ license: { termsLink: licence } }) : JSON.stringify([FAIR]);
      },
    };
    const now = () => new Date("2026-12-22T03:00:00Z");
    return { asked, importer: new LombardyFairsImporter(new WebsitePermission(portal, "test", LOMBARDY_TERMS), new LombardyFairsClient(portal), new LombardyFairMapper(), now) };
  };

  it("reads the fairs not over yet, after checking the licence", async () => {
    const { asked, importer: fairs } = importer("https://creativecommons.org/publicdomain/zero/1.0/legalcode");
    expect(await fairs.run()).toHaveLength(1);
    expect(new URL(asked[2]).searchParams.get("$where")).toBe("data_fine >= '2026-12-22'");
  });

  it("reads nothing when the licence changes", async () => {
    const { asked, importer: fairs } = importer("https://example.com/all-rights-reserved");
    await expect(fairs.run()).rejects.toThrow(PermissionDeniedError);
    expect(asked).toHaveLength(2);
  });
});
