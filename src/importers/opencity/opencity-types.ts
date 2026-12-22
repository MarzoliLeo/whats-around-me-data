// Shapes returned by the open data API of OpenCity Italia, the platform of many municipal websites (only the fields we
// use). The same API on every website: <website>/api/opendata/v2/content/search/<query>.

/** One evening, or a longer period: "2026-12-24T18:00:00+01:00", in local time. */
export interface OpenCityOccurrence {
  start: string;
  end: string;
}

interface CommonFields {
  event_title: string;
  time_interval: { events?: OpenCityOccurrence[] } | null;
  cost_notes?: string | null;
}

/** An event written on this website. */
export interface OwnEvent extends CommonFields {
  has_public_event_typology?: string[] | null;
  /** 1 only when the municipality ticked "free". */
  is_accessible_for_free?: number | null;
  /** 0, 0 when nobody put it on the map. */
  geo?: { latitude: number; longitude: number; address?: string } | null;
  takes_place_in?: { name: Record<string, string> }[] | null;
}

/** An event shared from the calendar of the area (Trento, Rovereto): the place always has coordinates. */
export interface SharedEvent extends CommonFields {
  virtual_has_public_event_typology?: { name: string }[] | null;
  virtual_takes_place_in?: { name: string; address?: string; latitude?: string; longitude?: string }[] | null;
}

export interface OpenCityEvent {
  metadata: { remoteId: string };
  /** By language; every website has Italian. */
  data: { "ita-IT"?: OwnEvent & SharedEvent };
}

export interface OpenCityPage {
  totalCount: number;
  searchHits: OpenCityEvent[];
}
