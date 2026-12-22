import { describe, expect, it } from "vitest";

import { RobotsRules } from "../src/permission/robots-rules";

const AGENT = "whats-around-me-importers/1.0 (+https://example.com)";

describe("RobotsRules", () => {
  it.each([
    ["no rules at all", "", true],
    ["everything allowed", "User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml", true],
    ["everything closed", "User-agent: *\nDisallow: /", false],
    ["an empty Disallow closes nothing", "User-agent: *\nDisallow:", true],
    ["only another section closed", "User-agent: *\nDisallow: /admin", true],
    ["our section closed", "User-agent: *\nDisallow: /it/eventi", false],
    ["the longest rule wins", "User-agent: *\nDisallow: /\nAllow: /it/eventi", true],
    ["closed for another program only", "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /", true],
    ["closed for us by name", "User-agent: whats-around-me-importers\nDisallow: /\n\nUser-agent: *\nAllow: /", false],
    ["two programs sharing a group", "User-agent: GPTBot\nUser-agent: *\nDisallow: /", false],
    ["a wildcard is any text", "User-agent: *\nDisallow: /it/ev*", false],
    ["a wildcard closes only the pages that match to the end", "User-agent: *\nDisallow: /*/browse?*&q=", true],
    ["a rule may start with a wildcard", "User-agent: *\nDisallow: */eventi", false],
    ["$ is the end of the address", "User-agent: *\nDisallow: /it$", true],
  ])("%s", (_name, robots, allowed) => {
    expect(new RobotsRules(robots).allows("/it/eventi", AGENT)).toBe(allowed);
  });

  it("reads the pause the website asks for, from our group only", () => {
    const robots = new RobotsRules("User-agent: GPTBot\nCrawl-delay: 60\n\nUser-agent: *\nAllow: /\nCrawl-delay: 5");
    expect(robots.crawlDelaySeconds(AGENT)).toBe(5);
    expect(new RobotsRules("User-agent: *\nAllow: /").crawlDelaySeconds(AGENT)).toBe(0);
  });
});
