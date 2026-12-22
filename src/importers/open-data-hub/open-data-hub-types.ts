// Shapes returned by the tourism API of the Open Data Hub of South Tyrol (only the fields we use).
// Documentation: https://tourism.opendatahub.com/swagger

export type ByLanguage<T> = Partial<Record<"it" | "de" | "en", T>>;

/** One day, or a period with the same hours every day. */
export interface HubEventDate {
  /** "2027-07-09T00:00:00", in local time. */
  From: string;
  To: string;
  /** "18:00:00"; from "00:00:00" to "23:59:00" nobody wrote the hours. */
  Begin?: string;
  End?: string;
  Cancelled?: string;
}

export interface HubEvent {
  Id: string;
  Detail?: ByLanguage<{ Title?: string }>;
  /** Past days included. */
  EventDate?: HubEventDate[];
  GpsInfo?: { Latitude: number; Longitude: number }[];
  ContactInfos?: ByLanguage<{ Address?: string; City?: string }>;
  EventUrls?: { Url?: ByLanguage<string> }[];
  LicenseInfo?: { License?: string; ClosedData?: boolean };
}

export interface HubPage {
  TotalPages: number;
  Items: HubEvent[];
}
