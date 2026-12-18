// The register writes titles in capitals, with an apostrophe for the accent and stray spaces:
// "SAGRA DELL' OSPITALITA'" → "Sagra dell'Ospitalità".

/** Never capitalised inside a title. */
const SMALL_WORDS = new Set(
  "a ad ai al alla alle allo agli con d da dal dalla de degli dei del dell della delle dello di e ed ed gli i il in l la le lo nel nell nella o per sotto su sul sull sulla tra un una uno".split(" "),
);
const ABBREVIATIONS = new Set(["igp", "dop", "ii", "iii", "ss"]);
/** Shortened words: here the apostrophe is not an accent. */
const CUT_WORDS = new Set(["po", "de", "ne", "ca"]);
const ACCENTED: Readonly<Record<string, string>> = { a: "à", e: "è", i: "ì", o: "ò", u: "ù" };

/** Edition numbers ("44^", "897esima", "- 7° edizione"): the register often keeps those of an earlier year. */
const EDITION = /\b\d+(\^|esima)\s*(edizione dell[ao]\s+)?|\s*-?\s*\d+° edizione$/gi;

export function readableTitle(published: string): string {
  const title = published
    .replace(EDITION, "")
    .replace(/\b(d|l|dell|all|nell|sull|sant)' (?=\p{L})/giu, "$1'")
    .replace(/\s+/g, " ")
    .trim();
  return isInOneCase(title) ? inTitleCase(title) : title;
}

/** A title someone already wrote with care ("Sagra della Zucca e del suo cappellaccio") is left as it is. */
function isInOneCase(title: string): boolean {
  const capitals = title.match(/\p{Lu}/gu)?.length ?? 0;
  const small = title.match(/\p{Ll}/gu)?.length ?? 0;
  return capitals > small || capitals === 0;
}

function inTitleCase(title: string): string {
  const accented = title.toLowerCase().replace(/(\p{L}*)([aeiou])'(?!\p{L})/gu, (whole, start: string, vowel: string) => {
    return CUT_WORDS.has(start + vowel) ? whole : start + ACCENTED[vowel];
  });
  return accented.replace(/\p{L}+/gu, (word, position: number) => {
    if (ABBREVIATIONS.has(word)) return word.toUpperCase();
    const opens = position === 0 || /(["(]|[.-] )$/.test(accented.slice(0, position));
    return SMALL_WORDS.has(word) && !opens ? word : word[0].toUpperCase() + word.slice(1);
  });
}
