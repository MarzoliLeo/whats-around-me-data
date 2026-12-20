import { HttpError } from "../http/http-error";
import type { Coordinates, PlaceQuery } from "./known-places";

/** Finds a written place on the map. An interface so tests can answer without the network. */
export interface PlaceSearch {
  search(query: PlaceQuery): Promise<Coordinates | null>;
}

/**
 * Nominatim (OpenStreetMap), https://operations.osmfoundation.org/policies/nominatim/: at most one request per second
 * for the whole application, a User-Agent that says who we are, results kept instead of asked again. Only
 * PlaceLocatorJob uses it, one place at a time, so the limit holds even when ten importers run together.
 * The coordinates are OpenStreetMap data (ODbL): the app credits OpenStreetMap.
 */
export class NominatimPlaceSearch implements PlaceSearch {
  private static readonly URL = "https://nominatim.openstreetmap.org/search";
  /** A little more than a second between two requests. */
  static readonly PAUSE_MS = 1_100;
  /** Only around the town: a "Piazza Garibaldi" elsewhere in Italy must not be taken. About 11 km. */
  private static readonly AROUND_DEGREES = 0.1;
  private static readonly TIMEOUT_MS = 20_000;

  private nextAllowedAt = 0;

  constructor(
    private readonly userAgent: string,
    private readonly sleep: (milliseconds: number) => Promise<unknown> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    private readonly now: () => number = Date.now,
  ) {}

  async search({ text, near }: PlaceQuery): Promise<Coordinates | null> {
    const wait = this.nextAllowedAt - this.now();
    if (wait > 0) await this.sleep(wait);
    this.nextAllowedAt = this.now() + NominatimPlaceSearch.PAUSE_MS;

    const d = NominatimPlaceSearch.AROUND_DEGREES;
    const url = new URL(NominatimPlaceSearch.URL);
    url.search = new URLSearchParams({
      q: text,
      format: "jsonv2",
      limit: "1",
      countrycodes: "it,ch",
      viewbox: [near.longitude - d, near.latitude + d, near.longitude + d, near.latitude - d].map((value) => value.toFixed(5)).join(","),
      bounded: "1",
    }).toString();
    const response = await fetch(url, {
      headers: { "User-Agent": this.userAgent, Accept: "application/json" },
      signal: AbortSignal.timeout(NominatimPlaceSearch.TIMEOUT_MS),
    });
    if (!response.ok) throw new HttpError(url.toString(), response.status);
    const [best] = await response.json<{ lat: string; lon: string }[]>();
    return best ? { latitude: Number(best.lat), longitude: Number(best.lon) } : null;
  }
}
