import { ApiRequestError } from './errors'
import { createMockClient } from './mockClient'
import type {
  ApiError,
  ApplicationView,
  CreateApplicationRequest,
  ReviewDecisionRequest,
  ReviewQueueResponse,
  Slot,
} from './types'

/** Everything the UI can ask the API to do. Both the real and the mock client implement this. */
export interface ApiClient {
  createApplication(body: CreateApplicationRequest): Promise<ApplicationView>
  /** Returns the whole application (new status + latest document per slot), as the API does. */
  uploadDocument(applicationId: number, slot: Slot, file: File): Promise<ApplicationView>
  getApplication(applicationId: number): Promise<ApplicationView>
  getReviewQueue(): Promise<ReviewQueueResponse>
  submitReview(applicationId: number, body: ReviewDecisionRequest): Promise<ApplicationView>
}

/**
 * THE ONE FLAG: VITE_API_MODE=live uses the real API; anything else (or unset) uses the mock.
 * Set it in web/.env (see web/.env.example). VITE_ variables end up in the browser bundle,
 * so never put a secret in one.
 */
export const API_MODE: 'live' | 'mock' = import.meta.env.VITE_API_MODE === 'live' ? 'live' : 'mock'

/** All calls are relative: the Vite dev proxy forwards /api/... to the API on :3001. */
const API_BASE = '/api'

/** Simulated login (decision 23): the API checks this header; the reviewer endpoints need "reviewer". */
export type Role = 'customer' | 'reviewer'

async function request<T>(path: string, role: Role, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('X-Role', role)

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers })
  } catch {
    throw new ApiRequestError(0, 'Cannot reach the server. Please try again.')
  }

  if (!response.ok) {
    let message = `Request failed (${response.status}).`
    try {
      const body = (await response.json()) as Partial<ApiError>
      if (typeof body.error === 'string') message = body.error
    } catch {
      // Body was not JSON — keep the generic message.
    }
    throw new ApiRequestError(response.status, message)
  }

  // NOTE: this is a type assertion, not a runtime check — we trust our own API's shape here.
  return (await response.json()) as T
}

function postJson<T>(path: string, role: Role, body: unknown): Promise<T> {
  return request<T>(path, role, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

const httpClient: ApiClient = {
  createApplication: (body) => postJson('/applications', 'customer', body),

  uploadDocument: (applicationId, slot, file) => {
    // multipart/form-data; the browser sets the Content-Type boundary itself, so we must not set it.
    // "slot" is appended before "file" so the server's multer has read it by the time the file arrives.
    const form = new FormData()
    form.append('slot', slot)
    form.append('file', file)
    return request(`/applications/${applicationId}/documents`, 'customer', { method: 'POST', body: form })
  },

  getApplication: (applicationId) => request(`/applications/${applicationId}`, 'customer'),

  getReviewQueue: () => request('/review-queue', 'reviewer'),

  submitReview: (applicationId, body) => postJson(`/applications/${applicationId}/review`, 'reviewer', body),
}

/** The client the rest of the UI imports. */
export const api: ApiClient = API_MODE === 'live' ? httpClient : createMockClient()
