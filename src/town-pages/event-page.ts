import type { AdmissionKind } from "whats-around-me-event-contract";

import type { WrittenPlace } from "../places/town-place";
import type { DayPeriod } from "../text/italian-dates";

/** One card of the list of events. An event held on three separate evenings can have three cards. */
export interface EventCard {
  url: string;
  title: string;
  /** As written: "Da 10 dicembre 2026 a 6 gennaio 2027". */
  when: string;
  /** As written: "Manifestazione musicale". */
  kind: string | null;
}

export interface EventPage {
  /** Null when the municipality did not fill in the place. */
  place: WrittenPlace | null;
  /** "17:00", as published; null when missing. */
  startTime: string | null;
  endTime: string | null;
  /** From the section "Costo": only free or paid, never its text. Null when missing or not clear. */
  admission: AdmissionKind | null;
  /** Only when the page says more than the card, which on some websites has no year or no last day. */
  period?: DayPeriod;
}

/** A card of the list together with its page. */
export interface PublishedEvent {
  card: EventCard;
  page: EventPage;
}
