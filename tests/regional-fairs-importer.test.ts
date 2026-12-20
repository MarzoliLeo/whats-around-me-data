import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { importedEventSchema } from "whats-around-me-event-contract";

import { HttpError } from "../src/http/http-error";
import type { PatientTextFetcher } from "../src/http/text-fetcher";
import { FairEventMapper } from "../src/importers/regional-fairs/fair-event-mapper";
import { readableTitle } from "../src/importers/regional-fairs/fair-title";
import type { FairsArchive } from "../src/importers/regional-fairs/fairs-archive";
import type { PublishedFair } from "../src/importers/regional-fairs/fairs-page";
import { fairUrl, parseFairsPage } from "../src/importers/regional-fairs/fairs-page";
import { REGION_TERMS, RegionalFairsImporter } from "../src/importers/regional-fairs/regional-fairs-importer";
import towns from "../src/importers/regional-fairs/towns.json";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";
import { WebsitePermission } from "../src/permission/website-permission";

const REGION = "https://www.regione.emilia-romagna.it";
const PAGE = readFileSync("tests/fixtures/regional-fairs/list.html", "utf8");
/** Some lines of the real list of 2026-12-18 (the whole list is on R2), with every line of Rimini's Christmas fair. */
const FAIRS: PublishedFair[] = JSON.parse(readFileSync("tests/fixtures/regional-fairs/fairs.json", "utf8"));
const archive = (fairs: PublishedFair[] | null): FairsArchive => ({
  load: async () => {
    if (!fairs) throw new Error("missing");
    return fairs;
  },
});
const LICENCE =
  "<p>Gli altri contenuti sono rilasciati sotto licenza <a>Creative Commons Attribution 4.0</a> e possono essere riprodotti, per qualsiasi fine, anche commerciale</p>";

class FakeRegion implements PatientTextFetcher {
  readonly asked: string[] = [];
  constructor(private readonly pages: Record<string, string>) {}
  waitAtLeast(): void {}
  async get(url: string): Promise<string> {
    this.asked.push(url);
    const page = this.pages[url.replace(REGION, "")];
    if (page === undefined) throw new HttpError(url, 404);
    return page;
  }
}

function importer(pages: Record<string, string>, today = "2026-12-18", fairs: PublishedFair[] | null = FAIRS) {
  const website = new FakeRegion(pages);
  const permission = new WebsitePermission(website, "test-agent", REGION_TERMS);
  const now = () => new Date(`${today}T03:00:00Z`);
  return { website, importer: new RegionalFairsImporter(permission, archive(fairs), new FairEventMapper(towns), now) };
}

describe("The saved page of the register", () => {
  it("gives day, town and title of each fair", () => {
    const read = parseFairsPage(PAGE);
    expect(read.length).toBeGreaterThan(3);
    expect(read[0]).toMatchObject({ year: "2026", town: "099014", startDay: "2026-12-18", title: "FIERA DI NATALE" });
  });

  it("builds the same address the page links to", () => {
    const [first] = parseFairsPage(PAGE);
    expect(PAGE.replaceAll("&amp;", "&")).toContain(fairUrl(first));
  });

  it("stops at a line it does not understand", () => {
    expect(() => parseFairsPage("<dl><dt>domani - FIERA</dt></dl>")).toThrow("Unreadable line");
  });
});

describe("readableTitle", () => {
  it.each([
    ["SAGRA DEI MACCHERONI E DELLA POLENTA", "Sagra dei Maccheroni e della Polenta"],
    ["FESTA DELL' OSPITALITA'", "Festa dell'Ospitalità"],
    ["FIERA D' AUTUNNO", "Fiera d'Autunno"],
    ["SAGRA DI SANT' ALBERTO", "Sagra di Sant'Alberto"],
    ["NOT DE BISO'", "Not de Bisò"],
    ["LA PIS UN PO' MA TOT. LA PIADINA ANIMA E TRADIZIONE", "La Pis un Po' Ma Tot. La Piadina Anima e Tradizione"],
    ['FIERA DE "LA NOTTEROSA" IN LIDO DEGLI ESTENSI', 'Fiera de "La Notterosa" in Lido degli Estensi'],
    ["FIERA DEL 1° MAGGIO", "Fiera del 1° Maggio"],
    ["FIERA DEI BUSKERS II", "Fiera dei Buskers II"],
    ["60^ FIERA E SAGRA DEL TARTUFO", "Fiera e Sagra del Tartufo"],
    ["897esima  FIERA DI SAN SIMONE", "Fiera di San Simone"],
    ["48^ EDIZIONE DELLA MOSTRA DELL'ARTIGIANATO", "Mostra dell'Artigianato"],
    ["FESTIVAL DEI CAMMINI DI ROMAGNA - 7° EDIZIONE", "Festival dei Cammini di Romagna"],
    ["44^ Festa dei Ciliegi in Fiore", "Festa dei Ciliegi in Fiore"],
    ["fiera 8 settembre", "Fiera 8 Settembre"],
    ["Sagra della Zucca e del suo cappellaccio", "Sagra della Zucca e del suo cappellaccio"],
  ])("%s", (published, readable) => expect(readableTitle(published)).toBe(readable));
});

describe("Regional fairs", () => {
  const open = { "/robots.txt": "User-agent: *\nDisallow: /search", "/note-legali": LICENCE };

  it("gives valid events, each with its own id, in a known town", async () => {
    const events = await importer(open).importer.run();
    expect(events.length).toBeGreaterThan(10);
    expect(new Set(events.map((event) => event.sourceId)).size).toBe(events.length);
    for (const event of events) importedEventSchema.parse(event);
  });

  it("puts together a fair listed several times", async () => {
    const events = await importer(open).importer.run();
    const christmas = events.filter((event) => event.address === "Rimini" && event.title === "Fiera di Natale");
    expect(christmas.map((event) => event.days)).toEqual([["2026-12-18", "2026-12-20"], ["2027-12-11", "2027-12-15", "2027-12-19"]]);
  });

  it("keeps the same event while its days go by", async () => {
    const idsOn = async (today: string) => (await importer(open, today).importer.run()).map((event) => event.sourceId);
    const before = await idsOn("2026-12-18");
    expect(before).toContain("2026-099014-fiera-di-natale");
    expect(await idsOn("2026-12-20")).toContain("2026-099014-fiera-di-natale");
    expect(await idsOn("2026-12-21")).not.toContain("2026-099014-fiera-di-natale");
  });

  it("leaves out the fairs already over", async () => {
    const events = await importer(open, "2027-06-01").importer.run();
    expect(events.every((event) => event.lastDay >= "2027-06-01")).toBe(true);
  });

  it("never opens the website closed to programs", async () => {
    const { website, importer: regional } = importer(open);
    await regional.run();
    expect(website.asked).toEqual([`${REGION}/robots.txt`, `${REGION}/note-legali`]);
  });

  it("fails, instead of removing every fair, when the list is missing from the archive", async () => {
    await expect(importer(open, "2026-12-18", null).importer.run()).rejects.toThrow("missing");
  });

  it("stops when the licence is gone", async () => {
    const changed = { ...open, "/note-legali": LICENCE.replace("Attribution 4.0", "Attribution-NonCommercial 4.0") };
    await expect(importer(changed).importer.run()).rejects.toThrow(PermissionDeniedError);
  });
});
