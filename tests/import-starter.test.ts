import { expect, it } from "vitest";

import type { ImportMessage } from "../src/import-queue-consumer";
import { startImports } from "../src/import-starter";

it("sends every source once, never more than 100 at a time", async () => {
  const batches: string[][] = [];
  const sendBatch = async (messages: Iterable<MessageSendRequest<ImportMessage>>) => {
    batches.push([...messages].map((message) => message.body.source));
    return undefined as never;
  };
  const sources = Array.from({ length: 152 }, (_, index) => `source-${index}`);
  await startImports(sources, { sendBatch });
  expect(batches.map((batch) => batch.length)).toEqual([100, 52]);
  expect(batches.flat()).toEqual(sources);
});
