import type { Coordinates, KnownPlaces, PlaceQuery } from "./known-places";

/** Coordinates found for places written without a map, by the text of their query; null = searched and not found. */
export type LocatedPlaces = ReadonlyMap<string, Coordinates | null>;

/** The coordinates already found; the places never searched are asked for (PlaceLocatorJob), for the next import. */
export async function locatePlaces(places: KnownPlaces, queries: PlaceQuery[]): Promise<LocatedPlaces> {
  const located = new Map<string, Coordinates | null>();
  for (const [text, query] of new Map(queries.map((query) => [query.text, query]))) {
    const found = await places.find(query);
    if (found === undefined) await places.ask(query);
    else located.set(text, found);
  }
  return located;
}
