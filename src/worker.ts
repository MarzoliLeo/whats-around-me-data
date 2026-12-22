// The importers' Worker. No web address: it only reacts to its two daily Cron Triggers and to its queues.
//   03:00 UTC → one message per source in the queue "event-import"
//   queue     → each source runs on its own (ImportQueueConsumer): read the source, send the events to the app
//   05:00 UTC → check that every source was imported in the last 26 hours, then search the places without a map
// This file only connects Cloudflare's events to the classes that handle them.

import type { EventImportApi } from "whats-around-me-event-contract";

import { LogAlertChannel, type AlertChannel } from "./alerts/alert-channel";
import { GitHubIssueAlerts } from "./alerts/github-issue-alerts";
import { ImportJob } from "./import-job";
import { ImportQueueConsumer, type ImportMessage } from "./import-queue-consumer";
import { startImports } from "./import-starter";
import { KvPageStore } from "./importers/municipium/page-store";
import { R2FairsArchive } from "./importers/regional-fairs/fairs-archive";
import { KvKnownPlaces } from "./places/known-places";
import { NominatimPlaceSearch } from "./places/nominatim-place-search";
import { PlaceLocatorJob } from "./places/place-locator-job";
import { createImporters, USER_AGENT } from "./sources";

/** Any other time starts the import, so it can also be started by hand (README, "Importare subito"). */
const CHECK_CRON = "0 5 * * *";

export default {
  /** No public address online (workers_dev is off); locally this answers instead of an error page. */
  fetch() {
    return new Response("Importers: no web pages here. Locally: /__scheduled?cron=0+3+*+*+*", { status: 404 });
  },

  async scheduled(controller, env) {
    const sources = importers(env).map((importer) => importer.source);
    if (controller.cron === CHECK_CRON) {
      await createJob(env).checkStale(sources);
      // Then the places the imports could not put on the map, one per second (tomorrow's import uses them).
      await new PlaceLocatorJob(new KvKnownPlaces(env.PAGES), new NominatimPlaceSearch(USER_AGENT)).run();
    } else {
      await startImports(sources, env.IMPORT_QUEUE);
    }
  },

  async queue(batch, env) {
    const consumer = new ImportQueueConsumer(importers(env), createJob(env));
    for (const message of batch.messages) await consumer.handle(batch.queue, message);
  },
} satisfies ExportedHandler<Env, ImportMessage>;

/** Every source, with the stores Cloudflare gives them: KV for the municipal pages and places, R2 for the fairs. */
function importers(env: Env) {
  return createImporters(new KvPageStore(env.PAGES), new R2FairsArchive(env.SOURCES), new KvKnownPlaces(env.PAGES), env.EVENTFROG_API_KEY ?? "");
}

function createJob(env: Env): ImportJob {
  return new ImportJob(app(env), alertChannel(env));
}

/**
 * The app, reached through the service binding (wrangler.json → services). Its methods are the EventImport
 * entrypoint of the app; the generated types only know "a Worker", so the contract's interface names them.
 */
function app(env: Env): EventImportApi {
  return env.APP as unknown as EventImportApi;
}

function alertChannel(env: Env): AlertChannel {
  return env.GITHUB_TOKEN ? new GitHubIssueAlerts(env.GITHUB_REPOSITORY, env.GITHUB_TOKEN) : new LogAlertChannel();
}
