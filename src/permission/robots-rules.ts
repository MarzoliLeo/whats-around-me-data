interface Rule {
  allow: boolean;
  path: string;
}

/**
 * What a website's robots.txt allows to a program (RFC 9309): the rules of the group that names us, otherwise those
 * of "*"; the longest matching path wins. A "*" inside a path is read as the end of it, which can only make us stay
 * away from more pages than asked.
 */
export class RobotsRules {
  private readonly groups = new Map<string, Rule[]>();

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
        if ((name !== "allow" && name !== "disallow") || value === "") continue;
        for (const agent of agents) this.groups.get(agent)?.push({ allow: name === "allow", path: value.split("*")[0] });
      }
    }
  }

  allows(path: string, agent: string): boolean {
    const own = [...this.groups.keys()].find((name) => name !== "*" && agent.toLowerCase().includes(name));
    const rules = this.groups.get(own ?? "*") ?? [];
    const matching = rules.filter((rule) => path.startsWith(rule.path));
    const longest = Math.max(0, ...matching.map((rule) => rule.path.length));
    const deciding = matching.filter((rule) => rule.path.length === longest);
    return deciding.length === 0 || deciding.some((rule) => rule.allow);
  }
}
