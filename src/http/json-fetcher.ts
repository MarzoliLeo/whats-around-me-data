/** Reads JSON over HTTP. An interface so callers can get caching (or a fake in tests) without changing. */
export interface JsonFetcher {
  get<T>(url: URL): Promise<T>;
}

export class HttpError extends Error {
  constructor(
    readonly url: string,
    readonly status: number,
  ) {
    super(`GET ${url} responded ${status}`);
    this.name = "HttpError";
  }
}

/** Plain fetch, with a recognisable User-Agent as public APIs ask, and a time limit. */
export class FetchJsonFetcher implements JsonFetcher {
  /** Nobody is waiting for an import, but a source that hangs must not hold the queue forever. */
  static readonly DEFAULT_TIMEOUT_MS = 60_000;

  constructor(
    private readonly userAgent: string,
    private readonly timeoutMs: number = FetchJsonFetcher.DEFAULT_TIMEOUT_MS,
  ) {}

  async get<T>(url: URL): Promise<T> {
    const response = await fetch(url, {
      headers: { "User-Agent": this.userAgent, Accept: "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new HttpError(this.redact(url), response.status);
    return (await response.json()) as T;
  }

  /** Never put API keys in error messages or logs. */
  private redact(url: URL): string {
    const safe = new URL(url);
    if (safe.searchParams.has("apikey")) safe.searchParams.set("apikey", "***");
    return safe.toString();
  }
}
