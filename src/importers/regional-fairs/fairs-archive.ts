import type { PublishedFair } from "./fairs-page";

/**
 * Where the files of the fairs live: Cloudflare R2, bucket "whats-around-me-sources" (private). Each save keeps the
 * page as the person saved it and the Region's legal notes read that day, so we can always show where a list came
 * from and under which licence; fairs.json is the list read by the importer.
 */
export const FAIRS_ARCHIVE = {
  bucket: "whats-around-me-sources",
  list: "regional-fairs/fairs.json",
  /** "regional-fairs/2026-12-18/saved-page.html": the day the page was saved. */
  savedPage: (day: string) => `regional-fairs/${day}/saved-page.html`,
  /** The legal notes as read when the list was uploaded, on `readOn`. */
  legalNotes: (day: string, readOn: string) => `regional-fairs/${day}/legal-notes-read-${readOn}.html`,
} as const;

export interface FairsArchive {
  /** The list of fairs. Throws when it is missing: an import without the list must alert, not remove every fair. */
  load(): Promise<PublishedFair[]>;
}

/** The archive on Cloudflare R2 (binding SOURCES in wrangler.json). */
export class R2FairsArchive implements FairsArchive {
  constructor(private readonly bucket: R2Bucket) {}

  async load(): Promise<PublishedFair[]> {
    const file = await this.bucket.get(FAIRS_ARCHIVE.list);
    if (!file) throw new Error(`${FAIRS_ARCHIVE.list} is missing from R2: run pnpm update:fairs (README)`);
    return file.json<PublishedFair[]>();
  }
}
