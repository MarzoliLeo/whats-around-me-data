import type { TextFetcher } from "../../http/text-fetcher";
import type { EventfrogEvent, EventfrogLocation, EventfrogProgramme, EventfrogRubric } from "./eventfrog-types";

/** The area to read: a circle, as the API asks. */
export interface SearchArea {
  latitude: number;
  longitude: number;
  radiusKm: number;
}

/** Talks to the Public API of Eventfrog. The key and the pause between requests are in the fetcher. */
export class EventfrogClient {
  private static readonly API = "https://api.eventfrog.net/public/v1";
  /** The most the API gives at once. */
  private static readonly PAGE_SIZE = 100;
  private static readonly MAX_READINGS = 3;

  constructor(private readonly http: TextFetcher) {}

  async read(area: SearchArea): Promise<EventfrogProgramme> {
    const events = await this.listEvents(area);
    const locations = await this.readLocations([...new Set(events.flatMap((event) => event.locationIds))]);
    const { rubrics } = await this.get<{ rubrics: EventfrogRubric[] }>("rubrics", []);
    return { events, locations, rubrics };
  }

  /**
   * An event that ends while we turn the pages moves the next ones up, and one could be skipped: then the total
   * changes, and the list is read again from the start.
   */
  private async listEvents(area: SearchArea): Promise<EventfrogEvent[]> {
    for (let reading = 1; reading <= EventfrogClient.MAX_READINGS; reading++) {
      const events = await this.listOnce(area);
      if (events) return events;
    }
    throw new Error("The list of Eventfrog kept changing while it was read");
  }

  /** Null when the list changed between the first page and the last one. */
  private async listOnce({ latitude, longitude, radiusKm }: SearchArea): Promise<EventfrogEvent[] | null> {
    const events = new Map<string, EventfrogEvent>();
    let total: number | null = null;
    for (let page = 1; total === null || (page - 1) * EventfrogClient.PAGE_SIZE < total; page++) {
      const answer = await this.get<{ totalNumberOfResources: number; events: EventfrogEvent[] }>("events", [
        ["lat", latitude],
        ["lng", longitude],
        ["r", radiusKm],
        ["country", "CH"],
        ["perPage", EventfrogClient.PAGE_SIZE],
        ["page", page],
      ]);
      if (total !== null && answer.totalNumberOfResources !== total) return null;
      total = answer.totalNumberOfResources;
      for (const event of answer.events) events.set(event.id, event);
    }
    return [...events.values()];
  }

  private async readLocations(ids: string[]): Promise<EventfrogLocation[]> {
    const locations: EventfrogLocation[] = [];
    for (let start = 0; start < ids.length; start += EventfrogClient.PAGE_SIZE) {
      const some = ids.slice(start, start + EventfrogClient.PAGE_SIZE).map((id): [string, string] => ["id", id]);
      locations.push(...(await this.get<{ locations: EventfrogLocation[] }>("locations", [...some, ["perPage", EventfrogClient.PAGE_SIZE]])).locations);
    }
    return locations;
  }

  private async get<T>(path: string, query: [string, string | number][]): Promise<T> {
    const search = new URLSearchParams(query.map(([name, value]) => [name, String(value)]));
    return JSON.parse(await this.http.get(`${EventfrogClient.API}/${path}?${search}`)) as T;
  }
}
