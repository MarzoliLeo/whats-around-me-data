import type { Town, WrittenPlace } from "../../places/town-place";
import { plainText } from "../../text/html-text";
import { slug } from "../../text/slug";
import type { OwnEvent, SharedEvent } from "./opencity-types";

/** The place of an event as the website writes it; null when it writes none. */
export function placeOf(town: Town, event: OwnEvent & SharedEvent): WrittenPlace | null {
  const shared = event.virtual_takes_place_in?.[0];
  if (shared) return written(town, shared.name, shared.address, Number(shared.latitude), Number(shared.longitude));
  const venue = event.takes_place_in?.[0]?.name["ita-IT"];
  return written(town, venue, event.geo?.address, event.geo?.latitude, event.geo?.longitude);
}

/** An address that only names the town ("38033 Cavalese (TN)") is a point in the middle of it, not the place. */
function written(town: Town, venue?: string, fullAddress?: string, latitude?: number, longitude?: number): WrittenPlace | null {
  const venueName = plainText(venue, 300);
  const address = plainText(fullAddress, 500);
  const isExact = Boolean(latitude && longitude && address && !namesOnlyTheTown(address, town));
  if (!venueName && !isExact) return null;
  return { venueName, address: isExact ? address : null, latitude: isExact ? latitude! : null, longitude: isExact ? longitude! : null };
}

function namesOnlyTheTown(address: string, town: Town): boolean {
  return slug(address.replace(/\b\d{5}\b|\([A-Z]{2}\)|\bItalia\b/g, " "), 200) === slug(town.name, 200);
}
