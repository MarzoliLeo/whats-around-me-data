import { afterEach, describe, expect, it, vi } from "vitest";

import type { Coordinates, KnownPlaces, PlaceQuery } from "../src/places/known-places";
import { NominatimPlaceSearch, type PlaceSearch } from "../src/places/nominatim-place-search";
import { PlaceLocatorJob } from "../src/places/place-locator-job";

const near = { latitude: 44.73, longitude: 11.29 };
const query = (text: string): PlaceQuery => ({ text, near });

class MemoryPlaces implements KnownPlaces {
  readonly remembered = new Map<string, Coordinates | null>();
  constructor(private readonly asked: PlaceQuery[]) {}
  async find() {
    return undefined;
  }
  async ask() {}
  async wanted(limit: number) {
    return this.asked.slice(0, limit);
  }
  async remember(place: PlaceQuery, found: Coordinates | null) {
    this.remembered.set(place.text, found);
  }
}

describe("PlaceLocatorJob", () => {
  it("searches every wanted place and remembers found and not found", async () => {
    const places = new MemoryPlaces([query("Piazza Guercino, Cento"), query("Nowhere, Cento")]);
    const search: PlaceSearch = { search: async ({ text }) => (text.startsWith("Piazza") ? { latitude: 44.727, longitude: 11.288 } : null) };
    expect(await new PlaceLocatorJob(places, search).run()).toBe(2);
    expect([...places.remembered]).toEqual([["Piazza Guercino, Cento", { latitude: 44.727, longitude: 11.288 }], ["Nowhere, Cento", null]]);
  });

  it("stops when the service fails, and leaves the rest for tomorrow", async () => {
    const places = new MemoryPlaces([query("A, Cento"), query("B, Cento")]);
    const search: PlaceSearch = { search: async () => Promise.reject(new Error("429")) };
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await new PlaceLocatorJob(places, search).run()).toBe(0);
    expect(places.remembered.size).toBe(0);
  });
});

describe("NominatimPlaceSearch", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks one place at a time, at most one per second, only around the town, and says who we are", async () => {
    const asked: { url: URL; agent: string | null }[] = [];
    vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
      asked.push({ url, agent: new Headers(init.headers).get("User-Agent") });
      return Response.json([{ lat: "44.727", lon: "11.288" }]);
    });
    let clock = 0;
    const waits: number[] = [];
    const search = new NominatimPlaceSearch("test-agent", async (ms) => waits.push(ms), () => clock);
    expect(await search.search(query("Piazza Guercino, Cento"))).toEqual({ latitude: 44.727, longitude: 11.288 });
    clock = 300;
    await search.search(query("Piazza Guercino, Cento"));
    expect(waits).toEqual([800]);
    expect(asked[0].agent).toBe("test-agent");
    expect(asked[0].url.searchParams.get("bounded")).toBe("1");
    expect(asked[0].url.searchParams.get("viewbox")).toBe("11.19000,44.83000,11.39000,44.63000");
  });

  it("answers null when nothing is found", async () => {
    vi.stubGlobal("fetch", async () => Response.json([]));
    expect(await new NominatimPlaceSearch("test-agent", async () => {}).search(query("Nowhere, Cento"))).toBeNull();
  });
});
