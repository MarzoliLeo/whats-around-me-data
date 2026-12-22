import type { Coordinates, PlaceQuery } from "./known-places";
import type { LocatedPlaces } from "./locate-places";

/** A town with its centre (OpenStreetMap): where an event goes when nothing more is known. */
export interface Town extends Coordinates {
  name: string;
}

/** A place as a municipality publishes it. */
export interface WrittenPlace {
  venueName: string | null;
  address: string | null;
  /** Null when the place is written without a map (Cento: "Piazza Guercino"). */
  latitude: number | null;
  longitude: number | null;
}

/** Where an event goes on the map: always coordinates, exact or the town's centre. */
export interface MappedPlace extends Coordinates {
  venueName: string | null;
  address: string | null;
}

/** An event further than this from the town has a wrong address. */
const MAX_DEGREES_FROM_TOWN = 0.35;

/**
 * The place to search on the map when it is written without one, or with coordinates far from the town:
 * "Piazza Guercino, Cento". Null when there is nothing written to search.
 */
export function queryInTown(town: Town, place: WrittenPlace | null): PlaceQuery | null {
  if (!place || isInTown(town, place)) return null;
  const written = [place.venueName, place.address !== place.venueName ? place.address : null].filter(Boolean);
  if (written.length === 0) return null;
  return { text: [...written, town.name].join(", "), near: { latitude: town.latitude, longitude: town.longitude } };
}

/**
 * The published place with its coordinates; otherwise the coordinates found from its name; otherwise only the town:
 * then no venue is given, so the app says that distance and directions are approximate.
 */
export function placeInTown(town: Town, place: WrittenPlace | null, located: LocatedPlaces): MappedPlace {
  if (place && isInTown(town, place)) return place as MappedPlace;
  const query = queryInTown(town, place);
  const found = query ? located.get(query.text) : null;
  if (place && found && isInTown(town, found)) {
    const address = place.address && place.address !== place.venueName ? `${place.address}, ${town.name}` : town.name;
    return { venueName: place.venueName, address, latitude: found.latitude, longitude: found.longitude };
  }
  return { venueName: null, address: town.name, latitude: town.latitude, longitude: town.longitude };
}

/** Coordinates given, and near the town: farther away the address is clearly wrong. */
function isInTown(town: Town, { latitude, longitude }: Pick<WrittenPlace, "latitude" | "longitude">): boolean {
  const near = (value: number | null, centre: number) => value !== null && Math.abs(value - centre) <= MAX_DEGREES_FROM_TOWN;
  return near(latitude, town.latitude) && near(longitude, town.longitude);
}
