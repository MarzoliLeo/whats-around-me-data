// Shapes returned by the Emilia-Romagna Tourism open data API (only the fields we use).
// Spec: https://github.com/APT-Servizi/openapi-ert

export interface ErtEventsPage {
  data: ErtEvent[];
  links: { next: string | null };
}

export interface ErtEvent {
  id: number;
  permalink: string;
  /** 1 when the event is over. */
  scaduto: number;
  /** 1 when published. */
  status: number;
  title: string;
  subtitle?: string | null;
  excerpt?: string | null;
  /** The whole text, in HTML. */
  description?: string | null;
  category?: ErtTaxonomyTerm[];
  target?: ErtTaxonomyTerm[];
  locations?: ErtLocation[];
  times?: { friendly_text?: string | null };
  dates: { from: string; to: string; dates?: string[] };
  ticketing?: ErtTicketing | null;
  /** Pictures; every event checked so far has one marked is_primary (the cover). */
  attachments?: ErtAttachment[] | null;
}

export interface ErtTicketing {
  /** 1 paid, 2 free, 3 some parts paid, 4 "see the website". Sometimes a number, sometimes a string. */
  type?: number | string | null;
  /** Free text: "€ 10,00", "da 15 a 25 euro", "vedi sito Internet"; empty when missing. */
  full_rate?: string | null;
  reduced_rate?: string | null;
  /** Who enters free: "bambini fino a 5 anni". */
  gratuity?: string | null;
}

export interface ErtAttachment {
  url: string;
  title?: string | null;
  /** Author or owner of the picture. */
  copyright?: string | null;
  width?: number | null;
  height?: number | null;
  is_primary?: number;
  /** "CC BY-NC-SA 3.0"; sometimes empty. */
  license?: string | null;
  license_url?: string | null;
}

export interface ErtTaxonomyTerm {
  id: number;
  name: string;
}

export interface ErtLocation {
  title?: string;
  city?: string;
  address?: string;
  number?: string;
  lat?: number | null;
  lng?: number | null;
}
