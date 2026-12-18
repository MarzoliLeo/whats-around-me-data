import { describe, expect, it } from "vitest";
import type { EventImportApi, ImportBatch, ImportResult, ImportRunSummary } from "whats-around-me-event-contract";

import type { Alert, AlertChannel } from "../src/alerts/alert-channel";
import { ImportJob } from "../src/import-job";
import type { Importer } from "../src/importer";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";

function fakeApp(result: Partial<ImportResult>, runs: ImportRunSummary[] = []) {
  const app = {
    saved: [] as ImportBatch[],
    failures: [] as string[],
    async save(batch: ImportBatch): Promise<ImportResult> {
      app.saved.push(batch);
      return { status: "ok", received: batch.events.length, added: 0, updated: 0, unchanged: 0, removed: 0, message: null, ...result };
    },
    async reportFailure(source: string) {
      app.failures.push(source);
    },
    async latestRuns() {
      return runs;
    },
  } satisfies EventImportApi & { saved: ImportBatch[]; failures: string[] };
  return app;
}

function alertsSink() {
  const raised: Alert[] = [];
  const channel: AlertChannel = { raise: async (alert) => void raised.push(alert) };
  return { raised, channel };
}

const importer: Importer = { source: "test-source", run: async () => [] };

describe("ImportJob", () => {
  it("sends what the importer found and raises nothing when the app says ok", async () => {
    const app = fakeApp({});
    const { raised, channel } = alertsSink();
    await new ImportJob(app, channel).run(importer);
    expect(app.saved[0]).toMatchObject({ contractVersion: 1, source: "test-source", events: [] });
    expect(raised).toEqual([]);
  });

  it("raises a suspicious or rejected import", async () => {
    const { raised, channel } = alertsSink();
    await new ImportJob(fakeApp({ status: "suspicious", message: "Received 0 events, the source had 41" }), channel).run(importer);
    expect(raised).toEqual([{ source: "test-source", kind: "suspicious", message: "Received 0 events, the source had 41" }]);
  });

  it("raises a permission alert when the source withdrew it", async () => {
    const app = fakeApp({});
    const { raised, channel } = alertsSink();
    await new ImportJob(app, channel).giveUp("test-source", new PermissionDeniedError("licence changed"));
    expect(app.failures).toEqual(["test-source"]);
    expect(raised).toEqual([{ source: "test-source", kind: "permission", message: "Not read, permission missing: licence changed" }]);
  });

  it("lets a source error through, so the queue retries", async () => {
    const failing: Importer = { source: "test-source", run: async () => Promise.reject(new Error("503")) };
    await expect(new ImportJob(fakeApp({}), alertsSink().channel).run(failing)).rejects.toThrow("503");
  });

  it("logs and raises a source that failed every attempt", async () => {
    const app = fakeApp({});
    const { raised, channel } = alertsSink();
    await new ImportJob(app, channel).giveUp("test-source", new Error("503"));
    expect(app.failures).toEqual(["test-source"]);
    expect(raised[0]).toMatchObject({ kind: "failed", message: "Could not import after retrying: 503" });
  });

  it("raises sources not imported in the last 26 hours, or never", async () => {
    const now = new Date("2026-12-13T05:00:00Z");
    const runs: ImportRunSummary[] = [
      { source: "fresh", startedAt: new Date("2026-12-13T03:00:00Z"), status: "ok", received: 10, message: null },
      { source: "old", startedAt: new Date("2026-12-11T03:00:00Z"), status: "ok", received: 10, message: null },
    ];
    const { raised, channel } = alertsSink();
    await new ImportJob(fakeApp({}, runs), channel).checkStale(["fresh", "old", "new"], now);
    expect(raised.map((alert) => [alert.source, alert.kind])).toEqual([["old", "stale"], ["new", "stale"]]);
  });
});
