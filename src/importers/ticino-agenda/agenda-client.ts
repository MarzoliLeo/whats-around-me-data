import type { TextFetcher } from "../../http/text-fetcher";
import type { AgendaEvent, AgendaListItem } from "./agenda-types";

/**
 * Talks to the API of the Ticino cultural agenda. The list has no times or texts, so each event needs one more
 * request: the pause between them is in the fetcher (AGENDA_PAUSE_MS).
 */
export class AgendaClient {
  /** With the final slash: without it the server redirects to an address without https. */
  private static readonly EVENTS_URL = "https://www3.ti.ch/Servizi/DECS/AC/v1/eventi/";

  constructor(private readonly http: TextFetcher) {}

  /** Every event not over yet, exhibitions included. */
  async listEvents(): Promise<AgendaListItem[]> {
    return await this.get<AgendaListItem[]>("records=all");
  }

  /** Null when the event was removed after the list was read. */
  async readEvent(id: string): Promise<AgendaEvent | null> {
    const [event] = await this.get<AgendaEvent[]>(`id=${encodeURIComponent(id)}`);
    return event ?? null;
  }

  private async get<T>(query: string): Promise<T> {
    return JSON.parse(await this.http.get(`${AgendaClient.EVENTS_URL}?${query}`)) as T;
  }
}
