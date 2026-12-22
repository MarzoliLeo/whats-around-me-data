import type { EventCategory } from "whats-around-me-event-contract";

/** In order: the first that matches wins. Italian, German and English, the languages of the Alpine sources. */
const CATEGORY_BY_WORD: ReadonlyArray<[RegExp, EventCategory]> = [
  [/\b(cinema|film|cineforum|kino|movies?)\b/i, "film"],
  [/\b(teatr\w*|commedia|spettacolo|cabaret|balletto|danza|marionett\w*|burattin\w*|theater\w*|theatre|schauspiel|kabarett|ballet|puppet\w*)\b/i, "theatre"],
  [/\b(concert\w*|musica\w*|orchestra|coro|cori|corale|banda|bandistic\w*|jazz|rock|gospel|opera|dj|karaoke|band|ballo|organo|violino|pianoforte|\w*konzert\w*|\w*musik\w*|chor|live music|music)\b/i, "music"],
  [/\b(mostr[ae]|esposizione|vernissage|pinacoteca|\w*ausstellung\w*|exhibition)\b/i, "art"],
  [/\b(mercat\w*|fier[ae]|\w*markt|\w*märkte|markets?|flea)\b/i, "fair"],
  [/\b(sagra|degustazion\w*|vin[oi]|birra|gastronomi\w*|cena|cucina|aperitiv\w*|sapori|formaggi\w*|spumante|grapp[ae]|cocktail|törggelen|castagn\w*|wein\w*|verkostung|tasting|wine|food|beer)\b/i, "food-festival"],
  [/\b(torneo|gara|corsa|maratona|triathlon|biathlon|coppa|pattin\w*|world cup|marcia|trail|partita|calcio|hockey|sci|ciaspol\w*|slittino|ski\w*|scialpinismo|\w*rennen|\w*lauf|marathon|race|tournament)\b/i, "sport"],
  [/\b(bambin\w*|famigli[ae]|famiglie|kinder\w*|familien\w*|kids|children|family)\b/i, "family"],
  [/\b(fest[ae]|festival|carnevale|natale|natalizi\w*|capodanno|epifania|befana|krampus\w*|presep\w*|patronale|\w*fest|silvester|weihnacht\w*|fasching\w*|christmas|carnival)\b/i, "celebration"],
];

/** What the title says about the kind of event; null when it says nothing. */
export function categoryByTitle(title: string): EventCategory | null {
  return CATEGORY_BY_WORD.find(([word]) => word.test(title))?.[1] ?? null;
}
