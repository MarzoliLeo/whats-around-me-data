import type { EventCategory, ImportedEvent } from "whats-around-me-event-contract";

import { readableTitle } from "../../text/readable-title";
import { slug } from "../../text/slug";
import { addressOf } from "./fair-place";
import { isSeason, scheduleOf } from "./fair-schedule";
import { withApostrophes } from "./lost-characters";
import type { LombardyFair } from "./lombardy-fairs-client";

/** Translates the register of Lombardy's fairs into the shared contract. Pure: no I/O. */
export class LombardyFairMapper {
  /** In order. The register only knows "Sagra" and "Fiera": the name says more. */
  private static readonly CATEGORY_BY_WORD: ReadonlyArray<[RegExp, EventCategory]> = [
    [/\b(torneo|gara|corsa|camminata|trail|vertical|marcia|memorial|calcio|bici|sci[ae]?|raduno)\b/i, "sport"],
    [/\b(sagra|gust\w*|sapori|birr\w*|beer|spiedo|salam\w*|risott\w*|polent\w*|tartufo|degustazion\w*|street food)\b/i, "food-festival"],
    [/\b(concert\w*|musica|music)\b/i, "music"],
    [/\bcinema\b/i, "film"],
    [/\b(fier[ae]|mercat\w*|vintage)\b/i, "fair"],
  ];

  /** A fair listed several times with the same name is one event on several days, with the same id every night. */
  toImportedEvents(fairs: LombardyFair[]): ImportedEvent[] {
    const groups = new Map<string, LombardyFair[]>();
    for (const fair of fairs.filter((each) => !isSeason(each))) {
      const id = `${fair.anno}-${fair.istat}-${slug(LombardyFairMapper.title(fair), 120)}`;
      groups.set(id, [...(groups.get(id) ?? []), fair]);
    }
    return [...groups].map(([id, lines]) => this.toEvent(id, lines));
  }

  private toEvent(sourceId: string, lines: LombardyFair[]): ImportedEvent {
    const [first] = [...lines].sort((a, b) => a.data_in.localeCompare(b.data_in));
    const title = LombardyFairMapper.title(first);
    return {
      sourceId,
      groupId: null,
      title,
      description: LombardyFairMapper.description(first.descriz, title),
      category: LombardyFairMapper.CATEGORY_BY_WORD.find(([word]) => word.test(title))?.[1] ?? (first.tipo === "Fiera" ? "fair" : "celebration"),
      ...scheduleOf(lines),
      venueName: null,
      address: addressOf(first),
      latitude: Number(first.geo_y),
      longitude: Number(first.geo_x),
      edition: LombardyFairMapper.edition(first.n_ediz),
      suggestedCompany: ["everyone"],
      image: null,
      url: first.url_programma.url,
      translations: {},
    };
  }

  private static title({ denom }: LombardyFair): string {
    return readableTitle(withApostrophes(denom));
  }

  /** Null when it only repeats the title. */
  private static description(published: string | undefined, title: string): string | null {
    const text = withApostrophes(published ?? "").replace(/\s+/g, " ").trim();
    if (slug(text, 300) === "" || slug(text, 300) === slug(title, 300)) return null;
    const inCapitals = text === text.toUpperCase();
    return inCapitals ? text[0] + text.slice(1).toLowerCase() : text;
  }

  /** Only a plain number that is not a year: "0", "2027" and "N.D." say nothing. */
  private static edition(published = ""): number | null {
    const number = /^\d{1,3}$/.test(published) ? Number(published) : 0;
    return number > 1 ? number : null;
  }
}
