import type { ImportMessage } from "./import-queue-consumer";

/** Cloudflare Queues refuses a whole batch with more messages than this. */
const MESSAGES_PER_BATCH = 100;

/** Starts the import of every source: one message each. */
export async function startImports(sources: string[], queue: Pick<Queue<ImportMessage>, "sendBatch">): Promise<void> {
  for (let start = 0; start < sources.length; start += MESSAGES_PER_BATCH) {
    await queue.sendBatch(sources.slice(start, start + MESSAGES_PER_BATCH).map((source) => ({ body: { source } })));
  }
}
