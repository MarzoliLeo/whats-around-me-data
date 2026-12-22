interface Rule {
  allow: boolean;
  path: string;
}

/**
 * What a website's robots.txt allows to a program (RFC 9309): the rules of the group that names us, otherwise those
 * of "*"; the longest matching path wins. Inside a path "*" is any text, and a final "$" is the end of the address.
 */
export class RobotsRules {
  private readonly groups = new Map<string, Rule[]>();
  private readonly delays = new Map<string, number>();

  constructor(robotsTxt: string) {
    let agents: string[] = [];
    let readingAgents = false;
    for (const line of robotsTxt.split(/\r?\n/)) {
      const [, field, value] = line.replace(/#.*/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i) ?? [];
      if (!field) continue;
      const name = field.toLowerCase();
      if (name === "user-agent") {
        if (!readingAgents) agents = [];
        agents.push(value.toLowerCase());
        readingAgents = true;
        for (const agent of agents) if (!this.groups.has(agent)) this.groups.set(agent, []);
      } else {
        readingAgents = false;
        if (name === "crawl-delay" && Number(value) > 0) for (const agent of agents) this.delays.set(agent, Number(value));
        if ((name !== "allow" && name !== "disallow") || value === "") continue;
        for (const agent of agents) this.groups.get(agent)?.push({ allow: name === "allow", path: value });
      }
    }
  }

  allows(path: string, agent: string): boolean {
    const rules = this.groups.get(this.groupOf(agent)) ?? [];
    const matching = rules.filter((rule) => matches(rule.path, path));
    const longest = Math.max(0, ...matching.map((rule) => rule.path.length));
    const deciding = matching.filter((rule) => rule.path.length === longest);
    return deciding.length === 0 || deciding.some((rule) => rule.allow);
  }

  /** The pause between two requests the website asks for (Crawl-delay), in seconds; 0 when it asks for none. */
  crawlDelaySeconds(agent: string): number {
    return this.delays.get(this.groupOf(agent)) ?? 0;
  }

  private groupOf(agent: string): string {
    return [...this.groups.keys()].find((name) => name !== "*" && agent.toLowerCase().includes(name)) ?? "*";
  }
}

function matches(rule: string, path: string): boolean {
  const toTheEnd = rule.endsWith("$");
  const parts = (toTheEnd ? rule.slice(0, -1) : rule).split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${parts.join(".*")}${toTheEnd ? "$" : ""}`).test(path);
}
