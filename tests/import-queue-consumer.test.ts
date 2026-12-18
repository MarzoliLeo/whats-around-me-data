import { describe, expect, it } from "vitest";

import type { ImportJob } from "../src/import-job";
import { ImportQueueConsumer, type ImportMessage } from "../src/import-queue-consumer";
import type { Importer } from "../src/importer";
import { PermissionDeniedError } from "../src/permission/permission-denied-error";

function message(source: string, attempts: number) {
  const outcome = { acked: false, retried: false };
  const msg = {
    body: { source },
    attempts,
    ack: () => void (outcome.acked = true),
    retry: () => void (outcome.retried = true),
  } as unknown as Message<ImportMessage>;
  return { msg, outcome };
}

function fakeJob(fails: boolean, error: Error = new Error("503")) {
  const calls = { run: 0, gaveUp: [] as string[] };
  const job = {
    run: async () => {
      calls.run++;
      if (fails) throw error;
    },
    giveUp: async (source: string) => void calls.gaveUp.push(source),
  } as unknown as ImportJob;
  return { job, calls };
}

const importer: Importer = { source: "test-source", run: async () => [] };

describe("ImportQueueConsumer", () => {
  it("acknowledges a source imported without errors", async () => {
    const { job } = fakeJob(false);
    const { msg, outcome } = message("test-source", 1);
    await new ImportQueueConsumer([importer], job).handle("event-import", msg);
    expect(outcome).toEqual({ acked: true, retried: false });
  });

  it("asks for a retry while attempts are left, then gives up and reports", async () => {
    const { job, calls } = fakeJob(true);
    const first = message("test-source", 1);
    await new ImportQueueConsumer([importer], job).handle("event-import", first.msg);
    expect(first.outcome).toEqual({ acked: false, retried: true });

    const last = message("test-source", 4);
    await new ImportQueueConsumer([importer], job).handle("event-import", last.msg);
    expect(last.outcome).toEqual({ acked: true, retried: false });
    expect(calls.gaveUp).toEqual(["test-source"]);
  });

  it("never retries a source that withdrew its permission", async () => {
    const { job, calls } = fakeJob(true, new PermissionDeniedError("licence changed"));
    const { msg, outcome } = message("test-source", 1);
    await new ImportQueueConsumer([importer], job).handle("event-import", msg);
    expect(outcome).toEqual({ acked: true, retried: false });
    expect(calls.gaveUp).toEqual(["test-source"]);
  });

  it("reports a message from the dead letter queue without running the importer", async () => {
    const { job, calls } = fakeJob(false);
    const { msg, outcome } = message("test-source", 1);
    await new ImportQueueConsumer([importer], job).handle("event-import-failed", msg);
    expect(calls).toEqual({ run: 0, gaveUp: ["test-source"] });
    expect(outcome.acked).toBe(true);
  });
});
