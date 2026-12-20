import type { KnownPlaces } from "./known-places";
import type { PlaceSearch } from "./nominatim-place-search";

/**
 * Once a day (Cron 05:00 UTC, after the imports): searches the places the importers could not put on the map, one at a
 * time. The next import uses the answers. If the service refuses or breaks, it stops: the rest waits for tomorrow.
 */
export class PlaceLocatorJob {
  /** About six minutes at one request per second: a long Cron run, little CPU (it mostly waits). */
  static readonly MAX_PER_DAY = 300;

  constructor(
    private readonly places: KnownPlaces,
    private readonly search: PlaceSearch,
  ) {}

  /** How many places it searched. */
  async run(): Promise<number> {
    const wanted = await this.places.wanted(PlaceLocatorJob.MAX_PER_DAY);
    let searched = 0;
    for (const query of wanted) {
      try {
        await this.places.remember(query, await this.search.search(query));
        searched++;
      } catch (error) {
        console.warn(`Place search stopped after ${searched}: ${String(error)}`);
        break;
      }
    }
    return searched;
  }
}
