// Saves the licence page of every source, as it is today, on Cloudflare: the proof of what we were allowed to do, and
// since when. The pages belong to whoever wrote them, so they never enter this public repository.
// Usage: pnpm save:licences [app folder]   (default: the private app-factory repository, beside this one)
//   R2  whats-around-me-sources/licences/<page>/<day>.html   the page's HTML; one already saved that day is skipped
//   D1  licence_proof (app database)                         one row per page: licence, day and time, address, words
//                                                            found, SHA-256 of the file
// Every file is read back from R2 and compared with its SHA-256 before its row is written. A page that no longer has
// the words we rely on, or that robots.txt closes to programs, is not saved: the command says which one and ends with
// an error. It uses the Wrangler login of this computer and the app's wrangler.jsonc, hence the app folder.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parse } from "node-html-parser";

import { HttpError } from "../src/http/http-error";
import { PoliteTextFetcher } from "../src/http/text-fetcher";
import { RobotsRules } from "../src/permission/robots-rules";
import { USER_AGENT } from "../src/sources";
import { LICENCE_PAGES, type LicencePage } from "./licence-pages";

const BUCKET = "whats-around-me-sources";
const PAGES_AT_ONCE = 5;
const appFolder = process.argv[2] ?? join(process.cwd(), "..", "app-factory", "apps", "whats-around-me");
const work = mkdtempSync(join(tmpdir(), "licences-"));

/** Wrangler from the app folder. On Windows it runs through the shell, so every argument is quoted. */
function wrangler(args: string[]): string {
  const windows = process.platform === "win32";
  const quoted = windows ? args.map((arg) => `"${arg}"`) : args;
  return execFileSync("pnpm", ["exec", "wrangler", ...quoted], { cwd: appFolder, shell: windows, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

/** A read: with --command Wrangler answers with the rows (with --file only with a summary). */
function read<T>(sql: string): T[] {
  const output = wrangler(["d1", "execute", "DB", "--remote", "--json", "--command", sql]);
  // Wrangler may write its progress first: the answer starts at the first line beginning with "[".
  const [result] = JSON.parse(output.slice(output.search(/^\[/m))) as { results: T[] }[];
  return result.results;
}

/** Writes from a file, so that the texts need no quoting for the shell. */
function write(sql: string): void {
  const file = join(work, "rows.sql");
  writeFileSync(file, sql);
  wrangler(["d1", "execute", "DB", "--remote", "--file", file]);
}

const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;

async function robotsOf(http: PoliteTextFetcher, origin: string): Promise<RobotsRules> {
  try {
    return new RobotsRules(await http.get(`${origin}/robots.txt`));
  } catch (error) {
    if (error instanceof HttpError && error.isGone) return new RobotsRules("");
    throw error;
  }
}

/** The words as they are written in the page. */
function quote(html: string, { url, wording }: LicencePage): string {
  const text = parse(html).textContent.replace(/\s+/g, " ");
  return wording
    .map((words) => {
      const found = text.match(words);
      if (!found) throw new Error(`${url} no longer says ${words}`);
      return found[0];
    })
    .join(" … ");
}

interface Downloaded {
  page: LicencePage;
  savedAt: Date;
  key: string;
  file: string;
  words: string;
  sha256: string;
}

/** Downloads and checks the page; null if already saved today. One fetcher per website, so the pause between requests is too. */
async function download(page: LicencePage, saved: Set<string>): Promise<Downloaded | null> {
  const savedAt = new Date();
  const key = `licences/${page.source}/${savedAt.toISOString().slice(0, 10)}.html`;
  if (saved.has(key)) return null;
  const http = new PoliteTextFetcher(USER_AGENT);
  const { origin, pathname } = new URL(page.url);
  if (!(await robotsOf(http, origin)).allows(pathname, USER_AGENT)) throw new Error(`${origin}/robots.txt closes ${pathname} to programs`);
  const html = await http.get(page.url);
  const words = quote(html, page);
  const file = join(work, `${page.source}.html`);
  writeFileSync(file, html);
  return { page, savedAt, key, file, words, sha256: createHash("sha256").update(html).digest("hex") };
}

/** A few pages at a time, in the order of the list: many towns share one server, which stops answering when asked all at once. */
async function downloadAll(pages: LicencePage[], saved: Set<string>): Promise<PromiseSettledResult<Downloaded | null>[]> {
  const results: PromiseSettledResult<Downloaded | null>[] = [];
  for (let start = 0; start < pages.length; start += PAGES_AT_ONCE) {
    results.push(...(await Promise.allSettled(pages.slice(start, start + PAGES_AT_ONCE).map((page) => download(page, saved)))));
  }
  return results;
}

/** Uploads the file and reads it back: the row is written only for a copy that matches. Returns the row. */
function store(page: Downloaded): string {
  wrangler(["r2", "object", "put", `${BUCKET}/${page.key}`, "--file", page.file, "--content-type", "text/html", "--remote"]);
  const copy = join(work, `${page.page.source}.copy.html`);
  wrangler(["r2", "object", "get", `${BUCKET}/${page.key}`, "--file", copy, "--remote"]);
  if (createHash("sha256").update(readFileSync(copy)).digest("hex") !== page.sha256) throw new Error(`the copy of ${page.key} on R2 differs`);
  const texts = [page.page.licence, page.page.source, String(page.savedAt.getTime()), page.page.url, page.words, page.key, page.sha256];
  const values = texts.map((value, index) => (index === 2 ? value : sqlText(value)));
  return `INSERT INTO licence_proof (licence_id, page, saved_at, url, words, file_key, sha256) VALUES (${values.join(", ")});`;
}

try {
  const saved = new Set(read<{ file_key: string }>("SELECT file_key FROM licence_proof").map((row) => row.file_key));
  const results = await downloadAll(LICENCE_PAGES, saved);
  const rows: string[] = [];
  const failures: string[] = [];
  results.forEach((result, index) => {
    const source = LICENCE_PAGES[index].source;
    if (result.status === "rejected") return void failures.push(`NOT SAVED ${source}: ${result.reason}`);
    if (!result.value) return;
    try {
      rows.push(store(result.value));
    } catch (error) {
      failures.push(`NOT SAVED ${source}: ${error}`);
    }
  });
  if (rows.length > 0) write(rows.join("\n"));
  failures.forEach((line) => console.error(line));
  const already = results.length - rows.length - failures.length;
  console.log(`${rows.length} saved, ${already} already saved today, ${failures.length} missing: R2 ${BUCKET}/licences and D1 licence_proof`);
  if (failures.length > 0) process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}
