// Shapes returned by the Public API of Eventfrog (only the fields we use).
// Specification: https://docs.api.eventfrog.net/openapi/publicapi-v1/bundle.yaml

/**
 * One text per language. Eventfrog has no Italian: organisers in Ticino write Italian in the English or German field,
 * so the key does not say which language the text is in.
 */
export type EventfrogText = Record<string, string | null>;

export interface EventfrogEvent {
  id: string;
  rubricId: number;
  title: EventfrogText;
  /** The event's page on Eventfrog. */
  url: string;
  /** "2027-02-26T19:30:00+01:00", in the time of the place. */
  begin: string;
  /** Missing when the organiser gave none. */
  end?: string;
  cancelled: boolean;
  visible: boolean;
  published: boolean;
  lowestTicketPrice?: number;
  /** Empty for online events and for places not known yet. */
  locationIds: string[];
  /** The name of the place for this event; better than the location's own title, often only a street. */
  locationAlias?: EventfrogText;
  shortDescription: EventfrogText;
  descriptionAsHTML: EventfrogText;
}

export interface EventfrogLocation {
  id: string;
  title: EventfrogText;
  addressLine?: string;
  zip?: string;
  city?: string;
  lat?: number;
  lng?: number;
}

/** A kind of event; parentId is 0 for the main ones ("Concerts"). */
export interface EventfrogRubric {
  id: number;
  parentId: number;
}

/** Everything read in one import. */
export interface EventfrogProgramme {
  events: EventfrogEvent[];
  locations: EventfrogLocation[];
  rubrics: EventfrogRubric[];
}
