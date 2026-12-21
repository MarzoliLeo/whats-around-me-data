import type { Coordinates } from "./known-places";
import towns from "./ticino-towns.json";

export interface TicinoTown extends Coordinates {
  name: string;
  postcode: string;
}

/** The official list of Swiss localities (swisstopo): Ticino and Italian-speaking Graubünden. */
export const TICINO_TOWNS: readonly TicinoTown[] = towns;
