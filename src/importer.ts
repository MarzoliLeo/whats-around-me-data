import type { ImportedEvent } from "whats-around-me-event-contract";

/**
 * One source of events (Strategy pattern). Each importer reads its source and returns every event it currently
 * publishes, in the shape of the shared contract. It does not write anything: the app does (see import-job.ts).
 * Throwing means "could not read the source": the queue retries later.
 */
export interface Importer {
  /** Machine name, used in event ids, logs and alerts: "emilia-romagna-tourism". */
  readonly source: string;
  run(): Promise<ImportedEvent[]>;
}
