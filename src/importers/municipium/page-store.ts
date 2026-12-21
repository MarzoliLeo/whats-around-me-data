import type { EventCard, EventPage } from "./municipium-pages";

/** What we took from an event's page the last time we opened it. */
export interface RememberedPage {
  /** The card as it was then: when the list shows something different, the page is opened again. */
  card: EventCard;
  page: EventPage;
  readAt: number;
}

/** Address of the event → its page. One per source. */
export type RememberedPages = Record<string, RememberedPage>;

export interface PageStore {
  load(source: string): Promise<RememberedPages>;
  save(source: string, pages: RememberedPages): Promise<void>;
}

/** Cloudflare KV (binding PAGES): one value per source, so an import costs one read and one write. */
export class KvPageStore implements PageStore {
  /** Raise it when parseEventPage reads something new: the pages remembered before are then ignored. */
  private static readonly VERSION = 3;
  /** A source that is no longer imported disappears by itself. */
  private static readonly KEEP_SECONDS = 30 * 24 * 60 * 60;

  constructor(private readonly kv: KVNamespace) {}

  async load(source: string): Promise<RememberedPages> {
    return (await this.kv.get<RememberedPages>(KvPageStore.keyOf(source), "json")) ?? {};
  }

  async save(source: string, pages: RememberedPages): Promise<void> {
    await this.kv.put(KvPageStore.keyOf(source), JSON.stringify(pages), { expirationTtl: KvPageStore.KEEP_SECONDS });
  }

  private static keyOf(source: string): string {
    return `v${KvPageStore.VERSION}:${source}`;
  }
}
