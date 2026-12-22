import { expect, it } from "vitest";

import { activeSources } from "../src/sources";

it("leaves out Lombardy while it is on hold, and nothing else", () => {
  const sources = ["lombardy-fairs", "municipium-lombardy-monza", "municipium-forli", "regional-fairs"].map((source) => ({ source }));
  expect(activeSources(sources)).toEqual(["municipium-forli", "regional-fairs"]);
});
