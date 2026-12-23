import type { Town } from "../../places/town-place";
import { CsiPlatform } from "./csi-platform";
import { KibernetesPlatform } from "./kibernetes-platform";
import { SiscomPlatform } from "./siscom-platform";
import type { TownWebsitePlatform } from "./town-website-platform";
import websites from "./town-websites.json";
import { WordpressPlatform } from "./wordpress-platform";

export const PLATFORMS = {
  csi: new CsiPlatform(),
  kibernetes: new KibernetesPlatform(),
  siscom: new SiscomPlatform(),
  wordpress: new WordpressPlatform(),
} satisfies Record<string, TownWebsitePlatform>;

export interface TownWebsite extends Town {
  /**
   * The region and the town: the source is called "town-piedmont-torino". The platform is not in it, because a town can
   * change it. Never change the id: the stored events are tied to it.
   */
  id: string;
  platform: keyof typeof PLATFORMS;
  website: string;
  eventsPath: string;
  legalNotesPath: string;
}

/**
 * Municipalities that really publish events and whose legal notes state CC BY 4.0 "for any purpose, even commercial",
 * with an open robots.txt: read one by one on 2026-12-23, and again before every import. How the list was made:
 * docs/sources.md.
 */
export const TOWN_WEBSITES = websites as TownWebsite[];
