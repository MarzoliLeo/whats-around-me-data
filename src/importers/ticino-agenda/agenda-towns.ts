import { TICINO_TOWNS, type TicinoTown } from "../../places/ticino-towns";

/**
 * The town of an event, from the official list of Swiss localities (swisstopo; Ticino and Italian-speaking Graubünden):
 * by name, otherwise by postcode ("San Nazzaro" is "S. Nazzaro" there). An event in several towns is put in the first.
 * Null outside the region and for online events, which cannot be put on the map.
 */
export function townOf(names: string | null, postcode: string | null): TicinoTown | null {
  const [name] = (names ?? "").split(",").map((part) => part.trim());
  if (!name || name.toLowerCase() === "online") return null;
  const sameName = TICINO_TOWNS.filter((town) => town.name === name);
  const samePostcode = TICINO_TOWNS.filter((town) => town.postcode === postcode);
  return sameName.find((town) => town.postcode === postcode) ?? sameName[0] ?? (samePostcode[0] ? { ...samePostcode[0], name } : null);
}
