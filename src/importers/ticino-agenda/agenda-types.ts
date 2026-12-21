// Shapes returned by the API of the Ticino cultural agenda (only the fields we use).
// Manual: https://hack.glam.opendata.ch/project/172

/** GET /eventi/?records=all: a plain list (only the paged answers wrap it in "data"), without texts or times. */
export interface AgendaListItem {
  id_evento: string;
  /** "Concerto", "Mostra permanente"… */
  tipologia: string;
}

/** GET /eventi/?id=…: the event, in a list of one. */
export interface AgendaEvent {
  evento: [AgendaEventTexts];
  tipologia: { descrizione_tipologia: string }[];
  ambiti: { descrizione_ambito: string }[];
  caratteristiche: { id: string }[];
  appuntamenti: AgendaAppointment[];
}

export interface AgendaEventTexts {
  id: string;
  titolo: string;
  sottotitolo: string | null;
  /** HTML. */
  descrizione: string | null;
  /** Venue and street together: "Teatro Foce, Via Foce 1". */
  luogo: string | null;
  /** Postcode of the first town. */
  npa: string | null;
  /** "Lugano"; several towns are separated by commas: "Locarno, Ascona". */
  localita: string | null;
}

/** One day ("lunedì 21 dicembre 2026"), or a period when it has a last day. */
export interface AgendaAppointment {
  data_inizio: string;
  /** "20:30"; "00:00" when nobody filled it in. */
  ora_inizio: string | null;
  data_fine: string | null;
  ora_fine: string | null;
}
