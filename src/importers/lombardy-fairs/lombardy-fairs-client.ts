import type { TextFetcher } from "../../http/text-fetcher";

/** One line of the register: one fair in one period. Empty fields are left out by the API. */
export interface LombardyFair {
  id: string;
  /** The name, in capitals. */
  denom: string;
  tipo: "Sagra" | "Fiera";
  /** Typed by hand: "12", "2027", "XXIII", "N.D.". */
  n_ediz?: string;
  descriz?: string;
  /** "2027-05-29T00:00:00.000" */
  data_in: string;
  data_fine: string;
  /** "00:00" and "23:59" when nobody wrote the time. */
  ora_in?: string;
  ora_fine?: string;
  anno: string;
  /** ISTAT code of the town. */
  istat: string;
  comune: string;
  /** "VIA", "PIAZZA", "ZONA"… */
  toponimo?: string;
  indirizzo?: string;
  civico?: string;
  cap?: string;
  geo_x: string;
  geo_y: string;
  /** The official programme, a PDF. */
  url_programma: { url: string };
}

/** Reads the register from the open data portal of Regione Lombardia (Socrata). One request gives every line. */
export class LombardyFairsClient {
  static readonly WEBSITE = "https://www.dati.lombardia.it";
  static readonly DATASET = "hs8z-dcey";
  /** Far more than a year of fairs (3,310 on 2026-12-22). */
  private static readonly MAX_LINES = 20_000;

  constructor(private readonly http: TextFetcher) {}

  /** The fairs not over yet. */
  async list(today: string): Promise<LombardyFair[]> {
    const query = new URLSearchParams({ $where: `data_fine >= '${today}'`, $order: "id", $limit: String(LombardyFairsClient.MAX_LINES) });
    const fairs = JSON.parse(await this.http.get(`${LombardyFairsClient.WEBSITE}/resource/${LombardyFairsClient.DATASET}.json?${query}`)) as LombardyFair[];
    if (fairs.length === LombardyFairsClient.MAX_LINES) throw new Error("The register no longer fits in one request");
    return fairs;
  }
}
