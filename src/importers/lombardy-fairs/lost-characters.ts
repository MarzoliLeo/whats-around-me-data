/** The register writes "¿" for the curly apostrophes and the long dashes it cannot store: "SANT¿ANDREA", "2027 ¿ TER". */
export function withApostrophes(text: string): string {
  return text.replace(/(\p{L})¿(?=\p{L})/gu, "$1'").replace(/\s*¿\s*/g, " – ").trim();
}
