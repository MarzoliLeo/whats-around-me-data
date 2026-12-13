/** Something about a source that a person (and later the repair agent) has to look at. */
export interface Alert {
  source: string;
  /**
   * failed: the source could not be read even after retrying; rejected: the app refused the data (contract);
   * suspicious: far fewer events than before; stale: the source has not been imported for more than a day.
   */
  kind: "failed" | "rejected" | "suspicious" | "stale";
  message: string;
}

/** Where alerts go. GitHub issues online; the log when there is no GitHub token (local development). */
export interface AlertChannel {
  raise(alert: Alert): Promise<void>;
}

export class LogAlertChannel implements AlertChannel {
  async raise(alert: Alert): Promise<void> {
    console.error(`ALERT [${alert.kind}] ${alert.source}: ${alert.message}`);
  }
}
