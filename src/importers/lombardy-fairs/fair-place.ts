import { withoutCapitals } from "../../text/readable-title";
import { withApostrophes } from "./lost-characters";
import type { LombardyFair } from "./lombardy-fairs-client";

/** Not a place: "ZONA DA DESTINARE", "VIA ITINERANTE". */
const NOWHERE = /\b(da (destinare|definire|stabilire)|itinerante|diverse|vari[ea]?)\b/i;
/** Every line has a kind of road, even when the place is not one: "VIA" + "AREA FESTE DI VIA ALDO MORO". */
const NAMES_ITS_KIND = /\b(via|vie|viale|piazza|piazzale|piazzetta|corso|largo|vicolo|area|parco|campo|centro|oratorio|palestra|lungolago)\b/i;
/** Kinds of place that are not part of an address: only what follows is worth showing. */
const VAGUE_KIND = /^(zona|localita'?|località)$/i;

/** "Via Italia, Paderno Dugnano"; only the town when the register gives no street. */
export function addressOf({ toponimo = "", indirizzo = "", civico = "", cap, comune }: LombardyFair): string {
  const town = withoutCapitals(comune);
  if (!indirizzo.trim() || NOWHERE.test(indirizzo)) return town;
  const place = withApostrophes(indirizzo.trim());
  const street = withoutCapitals(VAGUE_KIND.test(toponimo) || NAMES_ITS_KIND.test(place) ? place : `${toponimo} ${place}`);
  // Many towns write the postcode in the field of the house number.
  const number = /^\d/.test(civico) && civico !== cap ? ` ${civico}` : "";
  return `${street}${number}, ${town}`;
}
