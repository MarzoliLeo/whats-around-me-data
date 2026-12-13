// Secrets are not in wrangler.json, so `pnpm typegen` cannot see them: declared here.
interface Env {
  /** Fine-grained GitHub token for the alerts (Issues: read and write on this repository). Missing locally. */
  GITHUB_TOKEN?: string;
}
