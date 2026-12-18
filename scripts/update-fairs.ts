// Turns the list of fairs, saved by a person from the browser (Ctrl+S), into src/importers/regional-fairs/fairs.json.
// Only facts are kept: title, town and day. Usage: pnpm update:fairs "C:\...\Fiere su aree pubbliche….html"

import { readFileSync, writeFileSync } from "node:fs";

import { parseFairsPage } from "../src/importers/regional-fairs/fairs-page.ts";

const [, , savedPage] = process.argv;
if (!savedPage) throw new Error('Usage: pnpm update:fairs "<saved page.html>"');

const fairs = parseFairsPage(new TextDecoder("windows-1252").decode(readFileSync(savedPage)));
const lines = fairs.map((fair) => `  ${JSON.stringify(fair)}`).join(",\n");
writeFileSync("src/importers/regional-fairs/fairs.json", `[\n${lines}\n]\n`);
console.log(`${fairs.length} fairs, from ${fairs[0]?.startDay} to ${fairs.at(-1)?.startDay}`);
