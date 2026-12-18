import { CONTRACT_VERSION, type EventImportApi } from "whats-around-me-event-contract";

import type { AlertChannel } from "./alerts/alert-channel";
import type { Importer } from "./importer";
import { PermissionDeniedError } from "./permission/permission-denied-error";

/** A source not imported for longer than this is "stale": the daily run did not happen or never finished. */
const STALE_AFTER_MS = 26 * 60 * 60 * 1000;

/** What happens around one importer: run it, hand the events to the app, raise an alert when something is off. */
export class ImportJob {
  constructor(
    private readonly app: EventImportApi,
    private readonly alerts: AlertChannel,
  ) {}

  /** Throws when the source cannot be read, so the queue retries. A refused or suspicious batch does not retry. */
  async run(importer: Importer): Promise<void> {
    const events = await importer.run();
    const result = await this.app.save({ contractVersion: CONTRACT_VERSION, source: importer.source, events });
    console.log(`${importer.source}: ${result.status}, ${result.received} received, ${result.added} added, ${result.updated} updated, ${result.unchanged} unchanged, ${result.removed} removed`);
    if (result.status !== "ok") {
      await this.alerts.raise({ source: importer.source, kind: result.status, message: result.message ?? result.status });
    }
  }

  /** The last attempt failed too, or the source withdrew its permission: logged by the app and raised. */
  async giveUp(source: string, error: unknown): Promise<void> {
    const denied = error instanceof PermissionDeniedError;
    const reason = error instanceof Error ? error.message : String(error);
    const message = denied ? `Not read, permission missing: ${reason}` : `Could not import after retrying: ${reason}`;
    await this.app.reportFailure(source, message);
    await this.alerts.raise({ source, kind: denied ? "permission" : "failed", message });
  }

  /** Morning check: every active source must have run in the last 26 hours. */
  async checkStale(sources: string[], now: Date = new Date()): Promise<void> {
    const latest = new Map((await this.app.latestRuns()).map((run) => [run.source, run]));
    for (const source of sources) {
      const run = latest.get(source);
      if (run && now.getTime() - new Date(run.startedAt).getTime() <= STALE_AFTER_MS) continue;
      const message = run ? `Last run ${new Date(run.startedAt).toISOString()} (${run.status})` : "Never imported";
      await this.alerts.raise({ source, kind: "stale", message });
    }
  }
}
