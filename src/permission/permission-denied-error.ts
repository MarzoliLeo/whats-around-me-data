/**
 * The source does not (or no longer) allow us to use its events. Not a technical failure: it is never retried, the
 * source is not read and a "permission" alert asks a person to decide.
 */
export class PermissionDeniedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermissionDeniedError";
  }
}
