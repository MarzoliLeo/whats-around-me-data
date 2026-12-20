/** A point on the map. */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** A place written on a page without its map: "Piazza Guercino, Cento", searched near the town's centre. */
export interface PlaceQuery {
  text: string;
  near: Coordinates;
}

/**
 * The coordinates found for places written without a map. The importers only read here and say what they miss; one
 * job a day (PlaceLocatorJob) searches the missing ones, one at a time, as the geocoding service asks.
 */
export interface KnownPlaces {
  /** The coordinates found earlier; null when the search found nothing; undefined when never searched. */
  find(query: PlaceQuery): Promise<Coordinates | null | undefined>;
  /** Asks for a place to be searched in the next run of the job. */
  ask(query: PlaceQuery): Promise<void>;
  /** The places asked for and not searched yet, at most `limit`. */
  wanted(limit: number): Promise<PlaceQuery[]>;
  /** The answer of the search; the place is no longer wanted. */
  remember(query: PlaceQuery, found: Coordinates | null): Promise<void>;
}

type Stored = Coordinates | { notFound: true };

/**
 * Cloudflare KV (binding PAGES, next to the municipal pages): one key per place, so importers running at the same time
 * never overwrite each other. A place found is kept a year; one not found is searched again after a month.
 */
export class KvKnownPlaces implements KnownPlaces {
  private static readonly FOUND = "place:v1:";
  private static readonly WANTED = "place-wanted:v1:";
  private static readonly KEEP_FOUND_SECONDS = 365 * 24 * 60 * 60;
  private static readonly KEEP_NOT_FOUND_SECONDS = 30 * 24 * 60 * 60;

  constructor(private readonly kv: KVNamespace) {}

  async find(query: PlaceQuery): Promise<Coordinates | null | undefined> {
    const stored = await this.kv.get<Stored>(KvKnownPlaces.FOUND + query.text, "json");
    if (!stored) return undefined;
    return "notFound" in stored ? null : stored;
  }

  async ask(query: PlaceQuery): Promise<void> {
    await this.kv.put(KvKnownPlaces.WANTED + query.text, JSON.stringify(query));
  }

  async wanted(limit: number): Promise<PlaceQuery[]> {
    const { keys } = await this.kv.list({ prefix: KvKnownPlaces.WANTED, limit });
    const queries = await Promise.all(keys.map((key) => this.kv.get<PlaceQuery>(key.name, "json")));
    return queries.filter((query): query is PlaceQuery => query !== null);
  }

  async remember(query: PlaceQuery, found: Coordinates | null): Promise<void> {
    const stored: Stored = found ?? { notFound: true };
    const seconds = found ? KvKnownPlaces.KEEP_FOUND_SECONDS : KvKnownPlaces.KEEP_NOT_FOUND_SECONDS;
    await this.kv.put(KvKnownPlaces.FOUND + query.text, JSON.stringify(stored), { expirationTtl: seconds });
    await this.kv.delete(KvKnownPlaces.WANTED + query.text);
  }
}
