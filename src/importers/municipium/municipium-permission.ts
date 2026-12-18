import { parse } from "node-html-parser";

import { HttpError } from "../../http/http-error";
import type { TextFetcher } from "../../http/text-fetcher";
import { PermissionDeniedError } from "../../permission/permission-denied-error";
import { RobotsRules } from "../../permission/robots-rules";

/**
 * Checks, before every import, that the municipality still allows what we do:
 * - robots.txt lets a program read the events pages;
 * - the legal notes still publish the site's contents under CC BY 4.0, "for any purpose, even commercial".
 * If either is missing the events are not read at all. A website that does not answer is a normal failure instead.
 */
export class MunicipiumPermission {
  private static readonly EVENTS_PATH = "/it/eventi";
  /** The two sentences found in the legal notes of every municipality in municipalities.ts (2026-12-18). */
  private static readonly LICENCE = /rilasciati con licenza CC[- ]BY 4\.0/i;
  private static readonly COMMERCIAL_USE = /per qualsiasi fine,? anche commerciale/i;

  constructor(
    private readonly http: TextFetcher,
    private readonly userAgent: string,
  ) {}

  async check(website: string): Promise<void> {
    const robots = new RobotsRules((await this.readIfPresent(`${website}/robots.txt`)) ?? "");
    if (!robots.allows(MunicipiumPermission.EVENTS_PATH, this.userAgent)) {
      throw new PermissionDeniedError(`${website}/robots.txt no longer allows programs to read the events`);
    }

    const notesUrl = `${website}/it/legal_notices`;
    const notes = parse((await this.readIfPresent(notesUrl)) ?? "").textContent.replace(/\s+/g, " ");
    if (!MunicipiumPermission.LICENCE.test(notes) || !MunicipiumPermission.COMMERCIAL_USE.test(notes)) {
      throw new PermissionDeniedError(`${notesUrl} does not state the CC BY 4.0 licence with commercial use`);
    }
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
