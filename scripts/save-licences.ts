// Saves the licence page of every source, as it is today: the proof of what we were allowed to do, and since when.
// Usage: pnpm save:licences [folder]   (default: the private app-factory repository, beside this one)
//   <folder>/<source>/<day>.html   the page's HTML; one already saved that day is never written again
//   <folder>/register.csv          one line per page: source, day and time, address, words found, SHA-256 of the file
// A page that no longer has the words we rely on, or that robots.txt closes to programs, is not saved: the command
// says which one and ends with an error.

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "node-html-parser";

import { HttpError } from "../src/http/http-error";
import { PoliteTextFetcher } from "../src/http/text-fetcher";
import { RobotsRules } from "../src/permission/robots-rules";
import { USER_AGENT } from "../src/sources";
import { LICENCE_PAGES, type LicencePage } from "./licence-pages";

const folder = process.argv[2] ?? join(process.cwd(), "..", "app-factory", "apps", "whats-around-me", "docs", "sources", "licences");
const register = join(folder, "register.csv");

async function robotsOf(http: PoliteTextFetcher, origin: string): Promise<RobotsRules> {
  try {
    return new RobotsRules(await http.get(`${origin}/robots.txt`));
  } catch (error) {
    if (error instanceof HttpError && error.isGone) return new RobotsRules("");
    throw error;
  }
}

/** The words as they are written in the page, for the register. */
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

/** Its register line, or null if already saved today. One fetcher per website, so the pause between requests is too. */
async function save(page: LicencePage): Promise<string | null> {
  const savedAt = new Date().toISOString();
  const file = `${page.source}/${savedAt.slice(0, 10)}.html`;
  if (existsSync(join(folder, file))) return null;
  const http = new PoliteTextFetcher(USER_AGENT);
  const { origin, pathname } = new URL(page.url);
  if (!(await robotsOf(http, origin)).allows(pathname, USER_AGENT)) throw new Error(`${origin}/robots.txt closes ${pathname} to programs`);
  const html = await http.get(page.url);
  const words = quote(html, page);
  mkdirSync(join(folder, page.source), { recursive: true });
  writeFileSync(join(folder, file), html);
  const sha256 = createHash("sha256").update(html).digest("hex");
  return [page.source, savedAt, page.url, words, file, sha256].map((value) => `"${value.replaceAll('"', '""')}"`).join(",");
}

mkdirSync(folder, { recursive: true });
const results = await Promise.allSettled(LICENCE_PAGES.map(save));
const lines = results.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
if (!existsSync(register)) writeFileSync(register, "source,saved_at,url,words,file,sha256\n");
if (lines.length > 0) appendFileSync(register, `${lines.join("\n")}\n`);

results.forEach((result, index) => {
  if (result.status === "rejected") console.error(`NOT SAVED ${LICENCE_PAGES[index].source}: ${result.reason}`);
});
const missing = results.filter((result) => result.status === "rejected").length;
console.log(`${lines.length} saved, ${results.length - lines.length - missing} already saved today, ${missing} missing: ${folder}`);
if (missing > 0) process.exitCode = 1;
