export class HttpError extends Error {
  constructor(
    readonly url: string,
    readonly status: number,
  ) {
    super(`GET ${url} responded ${status}`);
    this.name = "HttpError";
  }

  /** The page does not exist (any more), as opposed to a server that is having a bad moment. */
  get isGone(): boolean {
    return this.status === 404 || this.status === 410;
  }
}
