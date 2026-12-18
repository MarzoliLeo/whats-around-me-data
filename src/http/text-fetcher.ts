import { HttpError } from "./http-error";

/** Reads web pages over HTTP. An interface so tests can answer with saved pages. */
export interface TextFetcher {
  get(url: string): Promise<string>;
}

/**
 * One page at a time, with a pause between one request and the next: a small website must not notice our visit.
 * Each importer has its own, so the pause applies to one website.
 */
export class PoliteTextFetcher implements TextFetcher {
  static readonly PAUSE_MS = 2_000;
  private static readonly TIMEOUT_MS = 30_000;

  private nextAllowedAt = 0;

  constructor(
    private readonly userAgent: string,
    private readonly pauseMs: number = PoliteTextFetcher.PAUSE_MS,
  ) {}

  async get(url: string): Promise<string> {
    const wait = this.nextAllowedAt - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": this.userAgent, Accept: "text/html,text/plain" },
        signal: AbortSignal.timeout(PoliteTextFetcher.TIMEOUT_MS),
      });
      if (!response.ok) throw new HttpError(url, response.status);
      return await response.text();
    } finally {
      this.nextAllowedAt = Date.now() + this.pauseMs;
    }
  }
}
