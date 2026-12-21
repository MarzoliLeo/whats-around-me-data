import { HttpError } from "./http-error";

/** Reads web pages over HTTP. An interface so tests can answer with saved pages. */
export interface TextFetcher {
  get(url: string): Promise<string>;
}

/** A fetcher that can be asked to go slower. */
export interface PatientTextFetcher extends TextFetcher {
  waitAtLeast(milliseconds: number): void;
}

/**
 * One page at a time, a request every PAUSE_MS at most: a small website must not notice our visit.
 * Each importer has its own, so the pause applies to one website.
 */
export class PoliteTextFetcher implements PatientTextFetcher {
  static readonly PAUSE_MS = 2_000;
  private static readonly TIMEOUT_MS = 30_000;

  private nextAllowedAt = 0;

  constructor(
    private readonly userAgent: string,
    private pauseMs: number = PoliteTextFetcher.PAUSE_MS,
    /** For an API with a key: sent as a header, so it never ends in an address, an error or a log. */
    private readonly apiKey: string | null = null,
  ) {}

  waitAtLeast(milliseconds: number): void {
    this.pauseMs = Math.max(this.pauseMs, milliseconds);
  }

  async get(url: string): Promise<string> {
    const wait = this.nextAllowedAt - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.nextAllowedAt = Date.now() + this.pauseMs;
    const response = await fetch(url, {
      headers: {
        "User-Agent": this.userAgent,
        Accept: this.apiKey ? "application/json" : "text/html,text/plain",
        ...(this.apiKey && { Authorization: `Bearer ${this.apiKey}` }),
      },
      signal: AbortSignal.timeout(PoliteTextFetcher.TIMEOUT_MS),
    });
    if (!response.ok) throw new HttpError(url, response.status);
    return await response.text();
  }
}
