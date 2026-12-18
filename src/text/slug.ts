/** "Sagra dell'Ospitalità" → "sagra-dell-ospitalita": for stable event ids. */
export function slug(text: string, max: number): string {
  const ascii = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return ascii.replace(/[^a-z0-9]+/g, "-").slice(0, max).replace(/^-+|-+$/g, "");
}
