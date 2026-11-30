/**
 * Thrown by the API client (real or mock) when a request fails.
 * `status` is the HTTP status (0 = network error, API not reachable).
 * `message` is safe to show to the user: it is the API's { error } text or a generic message.
 */
export class ApiRequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
  }
}
