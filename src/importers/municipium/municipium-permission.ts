import { EVEN_COMMERCIAL, type PublishedTerms } from "../../permission/website-permission";

/** The same on every website of municipalities.ts: the sentence was read on each of them on 2026-12-18. */
export const MUNICIPIUM_TERMS: PublishedTerms = {
  pathToRead: "/it/eventi",
  legalNotesPath: "/it/legal_notices",
  wording: [/rilasciati con licenza CC[- ]BY 4\.0/i, EVEN_COMMERCIAL],
};
