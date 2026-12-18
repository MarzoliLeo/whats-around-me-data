import type { ImportJob } from "./import-job";
import type { Importer } from "./importer";
import { PermissionDeniedError } from "./permission/permission-denied-error";

/** The body of a queue message: which source to import. */
export interface ImportMessage {
  source: string;
}

/** The main queue's name in wrangler.json; any other queue delivering here is its dead letter queue. */
export const IMPORT_QUEUE = "event-import";
/** Same as max_retries in wrangler.json: the delivery after the last retry gives up instead of retrying. */
const MAX_RETRIES = 3;

/**
 * Decides what happens to each queue message. Every message ends in exactly one of three ways:
 * - ack: done (imported, or given up and reported);
 * - retry: Cloudflare delivers it again after retry_delay (wrangler.json);
 * - neither, because the Worker crashed (time or memory limit): Cloudflare retries it too, and after the last retry
 *   moves it to the dead letter queue "event-import-failed", which also arrives here and is reported as failed.
 */
export class ImportQueueConsumer {
  private readonly importers: Map<string, Importer>;

  constructor(
    importers: Importer[],
    private readonly job: ImportJob,
  ) {
    this.importers = new Map(importers.map((importer) => [importer.source, importer]));
  }

  async handle(queue: string, message: Message<ImportMessage>): Promise<void> {
    const { source } = message.body;
    if (queue !== IMPORT_QUEUE) {
      await this.job.giveUp(source, new Error("the importer stopped without an answer (time or memory limit)"));
      return message.ack();
    }
    const importer = this.importers.get(source);
    if (!importer) {
      console.error(`Unknown source "${source}": message dropped`);
      return message.ack();
    }
    try {
      await this.job.run(importer);
      message.ack();
    } catch (error) {
      console.error(`${source}: attempt ${message.attempts} failed`, error);
      const canRetry = message.attempts <= MAX_RETRIES && !(error instanceof PermissionDeniedError);
      if (canRetry) return message.retry();
      await this.job.giveUp(source, error);
      message.ack();
    }
  }
}
