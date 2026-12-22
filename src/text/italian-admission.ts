import type { AdmissionKind } from "whats-around-me-event-contract";

/** "Ingresso libero", "partecipazione libera e gratuita", or a section that only says "Gratuito". */
const FREE = /\b(ingress[oi]|entrata|access[oi]|partecipazione|event[oi]|attivit|iniziativ[ae]|spettacol[oi]|concert[oi])[^.;\n]{0,60}\b(gratuit[oaie]|liber[oaie])\b|^\W*(costo\W+)?(gratuit[oaie]|gratis|liber[oa])\b/i;
/** A price ("€ 10", "10 euro") or the words "a pagamento", "biglietto". */
const PAID = /(€|\beuro)\s*\d|\d\s*(€|euro\b)|\ba pagamento\b|\bbigliett[oi]\b/i;
/** "Offerta libera", "non è gratuito", "gratuito salvo diversa indicazione": neither surely free nor a price. */
const UNCLEAR = /\bofferta\b|\bsalvo\b|\bnon\b[^.;\n]{0,20}\bgratuit/i;

/**
 * Free or paid, from what a municipality writes about the cost. A text that says both ("€ 10, gratuito fino a 12 anni")
 * or something else gives null: the app then shows nothing instead of a guess.
 */
export function readAdmission(section: string): AdmissionKind | null {
  if (UNCLEAR.test(section)) return null;
  const [free, paid] = [FREE.test(section), PAID.test(section)];
  if (free === paid) return null;
  return free ? "free" : "paid";
}
