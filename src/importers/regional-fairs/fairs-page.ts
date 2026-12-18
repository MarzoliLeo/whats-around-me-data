import { parse } from "node-html-parser";

/** One line of the Region's register of street fairs, as published. */
export interface PublishedFair {
  /** Year of the calendar, town (ISTAT code) and number: together they identify a fair at the source. */
  year: string;
  town: string;
  number: string;
  /** "2027-03-21": the day it starts. The list does not say when it ends. */
  startDay: string;
  title: string;
}

const REGISTER = "https://wwwservizi.regione.emilia-romagna.it/sagre/note.asp";

/** The fair's own page, with the same address the list gives. */
export function fairUrl({ year, town, number }: Pick<PublishedFair, "year" | "town" | "number">): string {
  return `${REGISTER}?anno=${year}&cod_co=${town}&progr_fiera=${number}&dt_datada=&dt_dataa=&r1=&strr_sede=&strr_provincia=&r2=&strs_keywords=`;
}

/**
 * Reads the list of fairs saved by a person from the browser. A line it does not understand is an error, not a skipped
 * line: if the page changes we want to notice while updating the file.
 */
export function parseFairsPage(html: string): PublishedFair[] {
  return parse(html)
    .querySelectorAll("dt")
    .map((line) => {
      const link = line.querySelector("a");
      const query = new URLSearchParams(link?.getAttribute("href")?.split("?")[1]);
      const [, day, month, year] = line.textContent.match(/^\s*(\d{2})\/(\d{2})\/(\d{4}) - /) ?? [];
      const fair = {
        year: query.get("anno") ?? "",
        town: query.get("cod_co") ?? "",
        number: query.get("progr_fiera") ?? "",
        startDay: `${year}-${month}-${day}`,
        title: link?.textContent.replace(/\s+/g, " ").trim() ?? "",
      };
      if (!year || Object.values(fair).includes("")) throw new Error(`Unreadable line: ${line.textContent.trim().slice(0, 200)}`);
      return fair;
    });
}
