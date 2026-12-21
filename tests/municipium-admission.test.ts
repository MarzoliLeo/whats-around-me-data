import { describe, expect, it } from "vitest";

import { readAdmission } from "../src/importers/municipium/admission";

describe("readAdmission", () => {
  it.each([
    ["Costo Ingresso libero", "free"],
    ["Costo Gratuito", "free"],
    ["Costo La partecipazione alla sfilata è libera e gratuita.", "free"],
    ["Costo € 10,00", "paid"],
    ["Costo Biglietto unico 5 euro", "paid"],
    ["Costo Intero € 10, ingresso gratuito fino a 12 anni", null],
    ["Costo Ingresso a offerta libera", null],
    ["Costo L'ingresso non è gratuito", null],
    ["Costo Gratuito salvo diversa indicazione", null],
    ["Costo Sono previste attività gratuite e a pagamento.", null],
    ["Costo Per conoscere il costo di ogni singolo evento consultare il sito ufficiale dell'evento.", null],
    ["Costo ingresso alla mostra gratuito", "free"],
    ["Costo L'accesso all'area del Christmas Village è libero e gratuito .", "free"],
    ["Costo Intero 12,00€ Ridotto 10,00€", "paid"],
    ["Costo Vedi locandina", null],
    ["", null],
  ])("%s -> %s", (section, expected) => {
    expect(readAdmission(section)).toBe(expected);
  });
});
