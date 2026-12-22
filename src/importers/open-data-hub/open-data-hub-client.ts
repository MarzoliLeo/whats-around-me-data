import type { TextFetcher } from "../../http/text-fetcher";
import type { HubEvent, HubPage } from "./open-data-hub-types";

/** Reads the events of South Tyrol, one page at a time: together they would be 45 MB, too much for the memory of a Worker. */
export class OpenDataHubClient {
  private static readonly EVENTS = "https://tourism.opendatahub.com/v1/Event";
  private static readonly FIELDS = "Id,Detail,EventDate,GpsInfo,ContactInfos,EventUrls,LicenseInfo";
  private static readonly PAGE_SIZE = 200;

  constructor(private readonly http: TextFetcher) {}

  /** The events that end from this day on. */
  async *pages(today: string): AsyncGenerator<HubEvent[]> {
    let last = 1;
    for (let page = 1; page <= last; page++) {
      const query = new URLSearchParams({
        pagenumber: String(page),
        pagesize: String(OpenDataHubClient.PAGE_SIZE),
        begindate: today,
        active: "true",
        removenullvalues: "true",
        fields: OpenDataHubClient.FIELDS,
      });
      const answer = JSON.parse(await this.http.get(`${OpenDataHubClient.EVENTS}?${query}`)) as HubPage;
      last = answer.TotalPages;
      yield answer.Items;
    }
  }
}
