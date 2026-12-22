import type { TextFetcher } from "../../http/text-fetcher";
import type { OpenCityEvent, OpenCityPage } from "./opencity-types";

/** Reads the events of the next year from the open data API of one municipal website. */
export class OpenCityClient {
  /** The part of the API that robots.txt opens to programs. */
  static readonly SEARCH_PATH = "/api/opendata/v2/content/search/";
  /** The most the API gives at once. */
  private static readonly PAGE_SIZE = 100;

  constructor(private readonly http: TextFetcher) {}

  async listEvents(website: string): Promise<OpenCityEvent[]> {
    const events = new Map<string, OpenCityEvent>();
    let total = Infinity;
    for (let offset = 0; offset < total; offset += OpenCityClient.PAGE_SIZE) {
      const query = `classes [event] and calendar[time_interval] = [today, next year] limit ${OpenCityClient.PAGE_SIZE} offset ${offset}`;
      const page = JSON.parse(await this.http.get(`${website}${OpenCityClient.SEARCH_PATH}${encodeURIComponent(query)}`)) as OpenCityPage;
      total = page.totalCount;
      for (const event of page.searchHits) events.set(event.metadata.remoteId, event);
    }
    return [...events.values()];
  }
}
