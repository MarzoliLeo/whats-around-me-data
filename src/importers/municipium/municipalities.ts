/** A municipality whose website runs on Municipium. */
export interface Municipality {
  /** Used in the source's name: "municipium-forli". Never change it: the stored events are tied to it. */
  id: string;
  name: string;
  website: string;
  /** The town centre (OpenStreetMap): where an event goes when its page has no place. */
  latitude: number;
  longitude: number;
}

/**
 * Only municipalities whose legal notes state CC BY 4.0 "for any purpose, even commercial" and whose robots.txt is
 * open, checked one by one on 2026-12-18 and again before every import (municipium-permission.ts).
 * Left out: Castell'Arquato, Gatteo and Piozzano (no legal notes), Rimini (the website did not answer).
 */
export const MUNICIPALITIES: Municipality[] = [
  { id: "alta-val-tidone", name: "Alta Val Tidone", website: "https://www.comune.altavaltidone.pc.it", latitude: 44.92, longitude: 9.3472 },
  { id: "baiso", name: "Baiso", website: "https://www.comune.baiso.re.it", latitude: 44.4968, longitude: 10.6017 },
  { id: "bellaria-igea-marina", name: "Bellaria-Igea Marina", website: "https://www.comune.bellaria-igea-marina.rn.it", latitude: 44.1421, longitude: 12.4697 },
  { id: "borghi", name: "Borghi", website: "https://www.comune.borghi.fc.it", latitude: 44.0316, longitude: 12.3544 },
  { id: "cadeo", name: "Cadeo", website: "https://www.comune.cadeo.pc.it", latitude: 44.9757, longitude: 9.8513 },
  { id: "calendasco", name: "Calendasco", website: "https://www.comune.calendasco.pc.it", latitude: 45.0873, longitude: 9.5975 },
  { id: "casalgrande", name: "Casalgrande", website: "https://www.comune.casalgrande.re.it", latitude: 44.588, longitude: 10.7373 },
  { id: "castel-san-giovanni", name: "Castel San Giovanni", website: "https://www.comune.castelsangiovanni.pc.it", latitude: 45.0591, longitude: 9.4342 },
  { id: "castellarano", name: "Castellarano", website: "https://www.comune.castellarano.re.it", latitude: 44.5103, longitude: 10.7286 },
  { id: "cattolica", name: "Cattolica", website: "https://www.comune.cattolica.rn.it", latitude: 43.964, longitude: 12.7442 },
  { id: "cento", name: "Cento", website: "https://www.comune.cento.fe.it", latitude: 44.7274, longitude: 11.2903 },
  { id: "cervia", name: "Cervia", website: "https://www.comune.cervia.ra.it", latitude: 44.261, longitude: 12.3495 },
  { id: "comacchio", name: "Comacchio", website: "https://www.comune.comacchio.fe.it", latitude: 44.6959, longitude: 12.1813 },
  { id: "cortemaggiore", name: "Cortemaggiore", website: "https://www.comune.cortemaggiore.pc.it", latitude: 44.9964, longitude: 9.9311 },
  { id: "fontevivo", name: "Fontevivo", website: "https://www.comune.fontevivo.pr.it", latitude: 44.8588, longitude: 10.1752 },
  { id: "forli", name: "Forlì", website: "https://www.comune.forli.fc.it", latitude: 44.2227, longitude: 12.0413 },
  { id: "gambettola", name: "Gambettola", website: "https://www.comune.gambettola.fc.it", latitude: 44.1191, longitude: 12.3459 },
  { id: "gossolengo", name: "Gossolengo", website: "https://www.comune.gossolengo.pc.it", latitude: 45.0011, longitude: 9.6162 },
  { id: "gragnano-trebbiense", name: "Gragnano Trebbiense", website: "https://www.comune.gragnanotrebbiense.pc.it", latitude: 45.0132, longitude: 9.569 },
  { id: "gualtieri", name: "Gualtieri", website: "https://www.comune.gualtieri.re.it", latitude: 44.905, longitude: 10.6302 },
  { id: "molinella", name: "Molinella", website: "https://www.comune.molinella.bo.it", latitude: 44.6209, longitude: 11.6702 },
  { id: "monchio-delle-corti", name: "Monchio delle Corti", website: "https://www.comune.monchio-delle-corti.pr.it", latitude: 44.413, longitude: 10.1242 },
  { id: "piacenza", name: "Piacenza", website: "https://www.comune.piacenza.it", latitude: 45.0535, longitude: 9.6947 },
  { id: "reggiolo", name: "Reggiolo", website: "https://www.comune.reggiolo.re.it", latitude: 44.9185, longitude: 10.8042 },
  { id: "riccione", name: "Riccione", website: "https://www.comune.riccione.rn.it", latitude: 43.9983, longitude: 12.6474 },
  { id: "rio-saliceto", name: "Rio Saliceto", website: "https://www.comune.riosaliceto.re.it", latitude: 44.8301, longitude: 10.8037 },
  { id: "rivergaro", name: "Rivergaro", website: "https://www.comune.rivergaro.pc.it", latitude: 44.9103, longitude: 9.5965 },
  { id: "roccabianca", name: "Roccabianca", website: "https://www.comune.roccabianca.pr.it", latitude: 45.0094, longitude: 10.2194 },
  { id: "rottofreno", name: "Rottofreno", website: "https://www.comune.rottofreno.pc.it", latitude: 45.0577, longitude: 9.5502 },
  { id: "rubiera", name: "Rubiera", website: "https://www.comune.rubiera.re.it", latitude: 44.6532, longitude: 10.7811 },
  { id: "san-mauro-pascoli", name: "San Mauro Pascoli", website: "https://www.comune.sanmauropascoli.fc.it", latitude: 44.1065, longitude: 12.4149 },
  { id: "sarmato", name: "Sarmato", website: "https://www.comune.sarmato.pc.it", latitude: 45.0598, longitude: 9.4913 },
  { id: "scandiano", name: "Scandiano", website: "https://www.comune.scandiano.re.it", latitude: 44.5993, longitude: 10.6878 },
  { id: "tizzano-val-parma", name: "Tizzano Val Parma", website: "https://www.comune.tizzano-val-parma.pr.it", latitude: 44.5205, longitude: 10.1992 },
  { id: "viano", name: "Viano", website: "https://www.comune.viano.re.it", latitude: 44.5437, longitude: 10.6216 },
];
