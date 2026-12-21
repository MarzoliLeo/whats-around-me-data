import { parse } from "node-html-parser";

import { HttpError } from "../http/http-error";
import type { PatientTextFetcher } from "../http/text-fetcher";
import { PermissionDeniedError } from "./permission-denied-error";
import { RobotsRules } from "./robots-rules";

/** Where a website says what may be done with its contents, and the words a person read there. */
export interface PublishedTerms {
  /** The page a program needs to open: robots.txt must allow it. */
  pathToRead: string;
  legalNotesPath: string;
  /** The words that name the licence and allow commercial use: every one must still be there. */
  wording: RegExp[];
}

/** How Italian public bodies write that CC BY contents can be used commercially too. */
export const EVEN_COMMERCIAL = /per qualsiasi fine,? anche commerciale/i;

/**
 * Checks, before every import, that a website still allows what we do:
 * - robots.txt lets a program read the page we need;
 * - the legal notes still publish the contents under the licence a person read there, commercial use included.
 * If either is missing nothing is read. A website that does not answer is a normal failure instead.
 * Returns which other pages may be opened: the legal notes speak only for this website, and robots.txt can close a
 * single page. If robots.txt asks for a longer pause between requests, it is respected from here on.
 */
export class WebsitePermission {
  constructor(
    private readonly http: PatientTextFetcher,
    private readonly userAgent: string,
    private readonly terms: PublishedTerms,
  ) {}

  async check(website: string): Promise<(url: string) => boolean> {
    const robots = new RobotsRules((await this.readIfPresent(`${website}/robots.txt`)) ?? "");
    if (!robots.allows(this.terms.pathToRead, this.userAgent)) {
      throw new PermissionDeniedError(`${website}/robots.txt no longer allows programs to read ${this.terms.pathToRead}`);
    }

    this.http.waitAtLeast(robots.crawlDelaySeconds(this.userAgent) * 1000);

    const notesUrl = `${website}${this.terms.legalNotesPath}`;
    const notes = parse((await this.readIfPresent(notesUrl)) ?? "").textContent.replace(/\s+/g, " ");
    if (!this.terms.wording.every((words) => words.test(notes))) {
      throw new PermissionDeniedError(`${notesUrl} no longer states the licence we rely on, with commercial use`);
    }

    return (url) => {
      const { origin, pathname, search } = new URL(url, website);
      return origin === new URL(website).origin && robots.allows(pathname + search, this.userAgent);
    };
  }

  /** Null when the page does not exist. */
  private async readIfPresent(url: string): Promise<string | null> {
    try {
      return await this.http.get(url);
    } catch (error) {
      if (error instanceof HttpError && error.isGone) return null;
      throw error;
    }
  }
}
