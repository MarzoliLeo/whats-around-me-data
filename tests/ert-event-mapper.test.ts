import { describe, expect, it } from "vitest";

import { importedEventSchema } from "whats-around-me-event-contract";

import type { ErtEvent } from "../src/importers/emilia-romagna-tourism/api-types";
import { ErtEventMapper } from "../src/importers/emilia-romagna-tourism/ert-event-mapper";

describe("ErtEventMapper.parseEdition", () => {
  it("reads a leading ordinal", () => {
    expect(ErtEventMapper.parseEdition("51ª Fiera del Formaggio di Fossa")).toBe(51);
    expect(ErtEventMapper.parseEdition("3a Sagra della rana")).toBe(3);
  });

  it("ignores dates and years", () => {
    expect(ErtEventMapper.parseEdition("2 agosto in piazza")).toBeNull();
    expect(ErtEventMapper.parseEdition("Festa 2026")).toBeNull();
  });
});

describe("ErtEventMapper.scheduledDays", () => {
  it("reads a far-apart first and last day as a continuous event", () => {
    expect(ErtEventMapper.scheduledDays({ from: "2026-12-08", to: "2027-01-06", dates: ["2026-12-08", "2027-01-06"] })).toEqual([]);
  });

  it("keeps two close dates as two separate days", () => {
    const dates = ["2026-12-31", "2027-01-01"];
    expect(ErtEventMapper.scheduledDays({ from: "2026-12-31", to: "2027-01-01", dates })).toEqual(dates);
  });

  it("keeps a real list of days", () => {
    const dates = ["2026-12-06", "2026-12-13", "2026-12-20"];
    expect(ErtEventMapper.scheduledDays({ from: "2026-12-06", to: "2026-12-20", dates })).toEqual(dates);
  });
});

describe("ErtEventMapper.cover", () => {
  const picture = (id: number, primary: number) => ({
    url: `https://cdn.example.com/${id}.webp`,
    copyright: ` Archivio <b>Comune</b> ${id} `,
    width: 1200,
    height: 800,
    is_primary: primary,
    license: "CC BY-NC-SA 3.0",
    license_url: "http://creativecommons.org/licenses/by-nc-sa/3.0/it/legalcode",
  });

  it("takes the primary picture, with its credit and licence", () => {
    expect(ErtEventMapper.cover([picture(1, 0), picture(2, 1)])).toEqual({
      url: "https://cdn.example.com/2.webp",
      width: 1200,
      height: 800,
      credit: "Archivio Comune 2",
      licence: "CC BY-NC-SA 3.0",
      licenceUrl: "http://creativecommons.org/licenses/by-nc-sa/3.0/it/legalcode",
    });
  });

  it("falls back to the first picture, and to none", () => {
    expect(ErtEventMapper.cover([picture(1, 0)])?.url).toBe("https://cdn.example.com/1.webp");
    expect(ErtEventMapper.cover([{ url: "http://insecure.example.com/x.jpg" }])).toBeNull();
    expect(ErtEventMapper.cover([])).toBeNull();
  });
});

describe("ErtEventMapper.toImportedEvents", () => {
  const raw: ErtEvent = {
    id: 4521,
    permalink: "https://example.com/it/eventi/presepe",
    scaduto: 0,
    status: 1,
    title: "51ª Fiera del Presepe",
    subtitle: "<p>Il presepe   più grande</p>",
    category: [{ id: 50046, name: "Natale" }],
    target: [{ id: 6001, name: "Famiglia" }],
    times: { friendly_text: "dalle 10" },
    dates: { from: "2026-12-08", to: "2027-01-06" },
    locations: [
      { title: "Piazza", city: "Gatteo", lat: 44.1, lng: 12.4 },
      { title: "Chiesa", city: "Cesena", lat: 44.14, lng: 12.25 },
      { title: "Senza coordinate" },
    ],
  };
  const english = { ...raw, title: "51st Nativity Fair", subtitle: "The largest nativity", permalink: "https://example.com/en/events/nativity" };

  it("makes one event per place with coordinates, grouped, valid for the contract", () => {
    const events = new ErtEventMapper().toImportedEvents(raw, english);
    expect(events.map((event) => [event.sourceId, event.groupId])).toEqual([["4521-1", "4521"], ["4521-2", "4521"]]);
    expect(events[0]).toMatchObject({
      title: "51ª Fiera del Presepe",
      description: "Il presepe più grande",
      category: "celebration",
      edition: 51,
      suggestedCompany: ["family"],
      translations: { en: { title: "51st Nativity Fair", description: "The largest nativity", url: "https://example.com/en/events/nativity", openingHours: "dalle 10" } },
    });
    for (const event of events) expect(importedEventSchema.safeParse(event).success).toBe(true);
  });

  it("keeps a single place ungrouped, and has no translation without the English event", () => {
    const [event] = new ErtEventMapper().toImportedEvents({ ...raw, locations: [raw.locations![0]] }, undefined);
    expect(event).toMatchObject({ sourceId: "4521", groupId: null, translations: {} });
  });
});

describe("ErtEventMapper descriptions", () => {
  const base = { id: 7, permalink: "https://example.com/e/7", scaduto: 0, status: 1, title: "Cibus", dates: { from: "2027-05-04", to: "2027-05-06" }, locations: [{ title: "Fiere di Parma", city: "Parma", lat: 44.8, lng: 10.3 }] };
  const describe_ = (fields: object) => new ErtEventMapper().toImportedEvents({ ...base, ...fields } as never, undefined)[0].description;

  it("takes the whole text with its paragraphs, not the excerpt cut in the middle of a word", () => {
    const description = "<p><strong>Dal 4 al 6 maggio</strong>, a Parma.</p><p>La vetrina pi&ugrave; importante &amp; l&#8217;evento.</p>";
    expect(describe_({ description, excerpt: "Dal 4 al 6 maggio, a Pa(...)", subtitle: "Salone" })).toBe("Dal 4 al 6 maggio, a Parma.\n\nLa vetrina più importante & l’evento.");
  });

  it("stops a long text at the end of a sentence", () => {
    const sentence = "Una frase di prova lunga abbastanza. ";
    const text = describe_({ description: `<p>${sentence.repeat(130)}</p>` }) ?? "";
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(text.endsWith("abbastanza.…")).toBe(true);
  });

  it("falls back to the excerpt, then to the subtitle", () => {
    expect(describe_({ excerpt: "Breve", subtitle: "Salone" })).toBe("Breve");
    expect(describe_({ subtitle: "Salone" })).toBe("Salone");
  });
});

describe("ErtEventMapper admission", () => {
  it.each([
    [{ type: 2, full_rate: "" }, { kind: "free", prices: null }],
    [{ type: 1, full_rate: "", reduced_rate: "", gratuity: "" }, { kind: "paid", prices: null }],
    [{ type: "1", full_rate: "€ 10", reduced_rate: "€ 8", gratuity: "fino a 5 anni" }, { kind: "paid", prices: "Intero: € 10; Ridotto: € 8; Gratuito: fino a 5 anni" }],
    [{ type: 3 }, { kind: "partly-paid", prices: null }],
    [{ type: 4, full_rate: "" }, null],
    [null, null],
  ])("reads %j", (ticketing, expected) => {
    expect(ErtEventMapper.admission(ticketing)).toEqual(expected);
  });
});
