import { describe, expect, it } from "vitest";

import type { ErtEvent } from "../src/importers/emilia-romagna-tourism/api-types";
import { normaliseDay, withNormalisedDates } from "../src/importers/emilia-romagna-tourism/ert-dates";

describe("source dates", () => {
  it("reads both separators and drops the time", () => {
    expect(normaliseDay("2026/10/01")).toBe("2026-10-01");
    expect(normaliseDay("2026-10-01 00:00:00")).toBe("2026-10-01");
    expect(normaliseDay("")).toBeNull();
    expect(normaliseDay("soon")).toBeNull();
  });

  it("cleans every date of an event, and drops one without a readable start", () => {
    const raw = { dates: { from: "2026/10/01", to: "2027/02/28", dates: ["2026/12/13", "x"] } } as ErtEvent;
    expect(withNormalisedDates(raw)?.dates).toEqual({ from: "2026-10-01", to: "2027-02-28", dates: ["2026-12-13"] });
    expect(withNormalisedDates({ dates: { from: "", to: "" } } as ErtEvent)).toBeNull();
  });
});
