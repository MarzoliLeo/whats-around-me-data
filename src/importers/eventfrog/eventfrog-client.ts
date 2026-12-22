import type { TextFetcher } from "../../http/text-fetcher";
import type { EventfrogEvent, EventfrogLocation, EventfrogProgramme, EventfrogRubric } from "./eventfrog-types";

/** Which events of Switzerland to read; what is missing sets no limit. */
export interface EventSearch {
  /** A circle, as the API asks. */
  area?: { latitude: number; longitude: number; radiusKm: number };
  /** Only these main rubrics, with all the rubrics inside them. */
  mainRubrics?: readonly number[];
  /** Only the events that start by this day. */
  until?: string;
}

type Query = [name: string, value: string | number][];

/** Talks to the Public API of Eventfrog. The key and the pause between requests are in the fetcher. */
export class EventfrogClient {
  private static readonly API = "https://api.eventfrog.net/public/v1";
  /** The most the API gives at once. */
  private static readonly PAGE_SIZE = 100;
  private static readonly MAX_READINGS = 3;

  constructor(private readonly http: TextFetcher) {}

  async read(search: EventSearch): Promise<EventfrogProgramme> {
    const { rubrics } = await this.get<{ rubrics: EventfrogRubric[] }>("rubrics", []);
    const events = await this.listEvents(EventfrogClient.queryOf(search, rubrics));
    const locations = await this.readLocations([...new Set(events.flatMap((event) => event.locationIds))]);
    return { events, locations, rubrics };
  }

  private static queryOf({ area, mainRubrics, until }: EventSearch, rubrics: EventfrogRubric[]): Query {
    const wanted = rubrics.filter(({ id, parentId }) => mainRubrics?.includes(parentId || id));
    return [
      ["country", "CH"],
      ...(area ? ([["lat", area.latitude], ["lng", area.longitude], ["r", area.radiusKm]] satisfies Query) : []),
      ...wanted.map(({ id }): Query[number] => ["rubId", id]),
      ...(until ? ([["to", until]] satisfies Query) : []),
    ];
  }

  /**
   * An event that ends while we turn the pages moves the next ones up, and one could be skipped: then the total
   * changes, and the list is read again from the start.
   */
  private async listEvents(query: Query): Promise<EventfrogEvent[]> {
    for (let reading = 1; reading <= EventfrogClient.MAX_READINGS; reading++) {
      const events = await this.listOnce(query);
      if (events) return events;
    }
    throw new Error("The list of Eventfrog kept changing while it was read");
  }

  /** Null when the list changed between the first page and the last one. */
  private async listOnce(query: Query): Promise<EventfrogEvent[] | null> {
    const events = new Map<string, EventfrogEvent>();
    let total: number | null = null;
    for (let page = 1; total === null || (page - 1) * EventfrogClient.PAGE_SIZE < total; page++) {
      const answer = await this.get<{ totalNumberOfResources: number; events: EventfrogEvent[] }>("events", [
        ...query,
        ["perPage", EventfrogClient.PAGE_SIZE],
        ["page", page],
      ]);
      if (total !== null && answer.totalNumberOfResources !== total) return null;
      total = answer.totalNumberOfResources;
      for (const event of answer.events) events.set(event.id, onlyUsedFields(event));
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

  private async get<T>(path: string, query: Query): Promise<T> {
    const search = new URLSearchParams(query.map(([name, value]) => [name, String(value)]));
    return JSON.parse(await this.http.get(`${EventfrogClient.API}/${path}?${search}`)) as T;
  }
}

/** All of Switzerland together must fit in the memory of a Worker (128 MB): the rest of each event is dropped at once. */
function onlyUsedFields(event: EventfrogEvent): EventfrogEvent {
  const { id, rubricId, title, url, begin, end, cancelled, visible, published, lowestTicketPrice, locationIds, locationAlias, shortDescription, descriptionAsHTML } = event;
  return { id, rubricId, title, url, begin, end, cancelled, visible, published, lowestTicketPrice, locationIds, locationAlias, shortDescription, descriptionAsHTML };
}
