import { describe, expect, it } from "vitest";

import { LICENCE_PAGES } from "../scripts/licence-pages";
import type { FairsArchive } from "../src/importers/regional-fairs/fairs-archive";
import type { PageStore } from "../src/importers/municipium/page-store";
import type { KnownPlaces } from "../src/places/known-places";
import { createImporters } from "../src/sources";

describe("licence pages", () => {
  const saved = LICENCE_PAGES.map((page) => page.source);

  it("has the proof of the licence for every active source", () => {
    // Creating the importers reads nothing: the stores are never used here.
    const sources = createImporters({} as PageStore, {} as FairsArchive, {} as KnownPlaces, "test-key").map((importer) => importer.source);
    expect(sources.filter((source) => !saved.includes(source))).toEqual([]);
  });

  it("names each page once", () => expect(new Set(saved).size).toBe(saved.length));
});
