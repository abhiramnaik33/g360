/** Thrown by services; the error middleware turns it into a JSON response. */
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}
