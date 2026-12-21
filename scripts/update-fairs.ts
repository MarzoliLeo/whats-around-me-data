// Uploads the list of fairs, saved by a person from the browser (Ctrl+S), to the archive on Cloudflare R2.
// Usage: pnpm update:fairs "C:\...\Fiere su aree pubbliche….html" [--local]
//   1. reads the page: only facts are kept (title, town, day), and every line must be understood;
//   2. checks that every fair becomes a valid event for the shared contract;
//   3. reads the Region's legal notes now and checks that the licence is still there;
//   4. uploads the saved page, the legal notes and fairs.json (--local: to the local R2 of `pnpm dev`).
// The saved page can then go: its copy on R2 is the one that counts.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { importedEventSchema } from "whats-around-me-event-contract";

import { FairEventMapper } from "../src/importers/regional-fairs/fair-event-mapper.ts";
import { FAIRS_ARCHIVE } from "../src/importers/regional-fairs/fairs-archive.ts";
import { parseFairsPage } from "../src/importers/regional-fairs/fairs-page.ts";
import { REGION_TERMS } from "../src/importers/regional-fairs/regional-fairs-importer.ts";
import towns from "../src/importers/regional-fairs/towns.json";

const LEGAL_NOTES_URL = `https://www.regione.emilia-romagna.it${REGION_TERMS.legalNotesPath}`;
const USER_AGENT = "whats-around-me-importers/1.0 (+https://whatsaroundme.app-factory.ch)";

/** pnpm runs the script from the root of the repository. */
const WRANGLER = join(process.cwd(), "node_modules", "wrangler", "bin", "wrangler.js");

const [, , savedPage, flag] = process.argv;
if (!savedPage) throw new Error('Usage: pnpm update:fairs "<saved page.html>" [--local]');
const where = flag === "--local" ? "--local" : "--remote";

const day = (date: Date) => date.toISOString().slice(0, 10);
const savedOn = day(statSync(savedPage).mtime);
const today = day(new Date());

const fairs = parseFairsPage(new TextDecoder("windows-1252").decode(readFileSync(savedPage)));
const events = new FairEventMapper(towns).toImportedEvents(fairs, today);
for (const event of events) importedEventSchema.parse(event);

const notes = await fetch(LEGAL_NOTES_URL, { headers: { "User-Agent": USER_AGENT } });
const notesHtml = await notes.text();
if (!notes.ok || !REGION_TERMS.wording[0].test(notesHtml)) throw new Error(`The licence is no longer in ${LEGAL_NOTES_URL}: nothing uploaded`);

const folder = mkdtempSync(join(tmpdir(), "fairs-"));
const list = join(folder, "fairs.json");
writeFileSync(list, `[\n${fairs.map((fair) => `  ${JSON.stringify(fair)}`).join(",\n")}\n]\n`);
const legalNotes = join(folder, "legal-notes.html");
writeFileSync(legalNotes, notesHtml);

const upload = (key: string, file: string, type: string) =>
  // Wrangler run by Node itself, without a shell: paths with spaces (as Windows saves pages) stay one argument.
  execFileSync(process.execPath, [WRANGLER, "r2", "object", "put", `${FAIRS_ARCHIVE.bucket}/${key}`, "--file", file, "--content-type", type, where], {
    stdio: "inherit",
  });
upload(FAIRS_ARCHIVE.savedPage(savedOn), savedPage, "text/html; charset=windows-1252");
upload(FAIRS_ARCHIVE.legalNotes(savedOn, today), legalNotes, "text/html; charset=utf-8");
upload(FAIRS_ARCHIVE.list, list, "application/json");

console.log(`${fairs.length} fairs (${events.length} events still to come), from ${fairs[0]?.startDay} to ${fairs.at(-1)?.startDay}, saved on ${savedOn}: uploaded ${where.slice(2)}`);
