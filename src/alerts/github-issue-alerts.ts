import type { Alert, AlertChannel } from "./alert-channel";

const API = "https://api.github.com";
const LABEL = "import-alert";

/**
 * Opens a GitHub issue in this repository for each alert, so it gets an email notification, a place to discuss it,
 * and later a starting point for the agent that investigates and proposes the fix.
 * The same problem on the same source does not open a second issue while the first is open: it adds a comment.
 * Token: fine-grained, only this repository, permission "Issues: read and write" (secret GITHUB_TOKEN).
 */
export class GitHubIssueAlerts implements AlertChannel {
  constructor(
    private readonly repository: string,
    private readonly token: string,
  ) {}

  async raise(alert: Alert): Promise<void> {
    const title = `[${alert.kind}] ${alert.source}`;
    const body = `${alert.message}\n\n_${new Date().toISOString()}_`;
    const open = await this.openIssueTitled(title);
    if (open) {
      await this.request(`/repos/${this.repository}/issues/${open}/comments`, { body });
    } else {
      await this.request(`/repos/${this.repository}/issues`, { title, body, labels: [LABEL, alert.kind] });
    }
  }

  private async openIssueTitled(title: string): Promise<number | null> {
    const response = await fetch(`${API}/repos/${this.repository}/issues?state=open&labels=${LABEL}&per_page=100`, {
      headers: this.headers(),
    });
    if (!response.ok) throw new Error(`GitHub issues list responded ${response.status}`);
    const issues = (await response.json()) as { number: number; title: string }[];
    return issues.find((issue) => issue.title === title)?.number ?? null;
  }

  private async request(path: string, payload: unknown): Promise<void> {
    const response = await fetch(`${API}${path}`, { method: "POST", headers: this.headers(), body: JSON.stringify(payload) });
    if (!response.ok) throw new Error(`GitHub ${path} responded ${response.status}`);
  }

  private headers(): HeadersInit {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "whats-around-me-importers",
      "X-GitHub-Api-Version": "2022-11-28",
    };
  }
}
