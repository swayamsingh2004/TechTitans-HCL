/**
 * SIMULATED API — used while the real API is not ready (VITE_API_MODE is not "live").
 * Keeps data in memory (lost on page reload). All names and addresses are synthetic.
 *
 * The mock does NOT run the real rules. To demo each outcome, the upload result is chosen
 * from the file name:
 *   name contains "fix"     -> FIX_NEEDED (e.g. "address-fix.pdf")
 *   name contains "review"  -> NEEDS_REVIEW (e.g. "id-review.pdf")
 *   anything else           -> PASS
 */
import type { ApiClient } from './client'
import { ApiRequestError } from './errors'
import type { ApplicationStatus, ApplicationView, DocumentView, ExtractedFields, Slot } from './types'

const MOCK_DELAY_MS = 400 // so loading states are visible in the UI

function delay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS))
}

/** Return a copy so UI code can never change the mock's stored data by accident. */
function copy<T>(value: T): T {
  return structuredClone(value)
}

/**
 * Rough stand-in for rule R6, for the mock only. The real outcome is computed by the server.
 * Order matters: a customer fix comes before review (decision 18).
 */
function mockStatus(documents: ApplicationView['documents']): ApplicationStatus {
  const docs = Object.values(documents)
  if (docs.some((d) => d.result === 'FIX_NEEDED')) return 'FIX_NEEDED'
  if (!documents.identity || !documents.address) return 'AWAITING_DOCUMENTS'
  if (docs.some((d) => d.result === 'NEEDS_REVIEW')) return 'NEEDS_REVIEW'
  return 'DOCUMENTS_ACCEPTED'
}

function fakeExtracted(slot: Slot, app: ApplicationView, nameOnDocument: string): ExtractedFields {
  return slot === 'identity'
    ? { documentType: 'identity_document', fullName: nameOnDocument, address: null, issueDate: '2022-03-10', expiryDate: '2030-03-09' }
    : { documentType: 'proof_of_address', fullName: nameOnDocument, address: app.address, issueDate: '2026-11-02', expiryDate: null }
}

function fakeDocument(id: number, slot: Slot, fileName: string, app: ApplicationView): DocumentView {
  const name = fileName.toLowerCase()
  const uploadedAt = new Date().toISOString()

  if (name.includes('fix')) {
    const message =
      slot === 'address'
        ? 'Your proof of address is older than 3 months. Please upload one issued in the last 3 months.'
        : 'Your identity document has expired. Please upload a valid one.'
    return { id, slot, result: 'FIX_NEEDED', reasons: [{ rule: slot === 'address' ? 'R2' : 'R3', message }], extracted: fakeExtracted(slot, app, app.fullName), uploadedAt }
  }

  if (name.includes('review')) {
    // Simulates rule R4: the name on the document differs from the form.
    const initialOnly = `${app.fullName.charAt(0)}. ${app.fullName.split(' ').slice(-1)[0]}`
    return {
      id, slot, result: 'NEEDS_REVIEW',
      reasons: [{ rule: 'R4', message: `Name on the document ("${initialOnly}") does not match the form ("${app.fullName}").` }],
      extracted: fakeExtracted(slot, app, initialOnly),
      uploadedAt,
    }
  }

  return { id, slot, result: 'PASS', reasons: [], extracted: fakeExtracted(slot, app, app.fullName), uploadedAt }
}

/** Two synthetic applications already waiting for review, so the Reviewer view has data. */
function seedApplications(): ApplicationView[] {
  return [
    {
      id: 1, fullName: 'Asha Rendell', address: '14 Maple Row, Sampletown, ST1 2AB', dateOfBirth: '1991-04-18',
      status: 'NEEDS_REVIEW', createdAt: '2026-11-30T09:12:00.000Z',
      documents: {
        identity: {
          id: 1, slot: 'identity', result: 'NEEDS_REVIEW',
          reasons: [{ rule: 'R4', message: 'Name on the document ("A. Rendell") does not match the form ("Asha Rendell").' }],
          extracted: { documentType: 'identity_document', fullName: 'A. Rendell', address: null, issueDate: '2021-06-01', expiryDate: '2031-05-31' },
          uploadedAt: '2026-11-30T09:14:00.000Z',
        },
        address: {
          id: 2, slot: 'address', result: 'PASS', reasons: [],
          extracted: { documentType: 'proof_of_address', fullName: 'Asha Rendell', address: '14 Maple Row, Sampletown, ST1 2AB', issueDate: '2026-10-20', expiryDate: null },
          uploadedAt: '2026-11-30T09:15:00.000Z',
        },
      },
    },
    {
      id: 2, fullName: 'Tomasz Okonkwo-Lind', address: '3 Harbour View, Exampleford, EX4 9ZZ', dateOfBirth: '1985-11-02',
      status: 'NEEDS_REVIEW', createdAt: '2026-11-30T10:40:00.000Z',
      documents: {
        identity: {
          id: 3, slot: 'identity', result: 'PASS', reasons: [],
          extracted: { documentType: 'identity_document', fullName: 'Tomasz Okonkwo-Lind', address: null, issueDate: '2020-01-15', expiryDate: '2030-01-14' },
          uploadedAt: '2026-11-30T10:42:00.000Z',
        },
        address: {
          id: 4, slot: 'address', result: 'NEEDS_REVIEW',
          reasons: [{ rule: 'R5', message: 'Could not read the issue date reliably.' }],
          extracted: { documentType: 'proof_of_address', fullName: 'Tomasz Okonkwo-Lind', address: '3 Harbour View, Exampleford, EX4 9ZZ', issueDate: null, expiryDate: null },
          uploadedAt: '2026-11-30T10:43:00.000Z',
        },
      },
    },
  ]
}

export function createMockClient(): ApiClient {
  const applications = new Map<number, ApplicationView>(seedApplications().map((a) => [a.id, a]))
  let nextApplicationId = 3
  let nextDocumentId = 5

  function find(id: number): ApplicationView {
    const app = applications.get(id)
    if (!app) throw new ApiRequestError(404, 'Application not found.')
    return app
  }

  return {
    async createApplication(body) {
      await delay()
      if (!body.fullName.trim() || !body.address.trim() || !body.dateOfBirth) {
        throw new ApiRequestError(400, 'Full name, address and date of birth are required.')
      }
      const app: ApplicationView = {
        id: nextApplicationId++, fullName: body.fullName, address: body.address, dateOfBirth: body.dateOfBirth,
        status: 'AWAITING_DOCUMENTS', createdAt: new Date().toISOString(), documents: {},
      }
      applications.set(app.id, app)
      return copy(app)
    },

    async uploadDocument(applicationId, slot, file) {
      await delay()
      const app = find(applicationId)
      if (file.type !== 'application/pdf') throw new ApiRequestError(400, 'Only PDF files are accepted.')
      if (app.status === 'APPROVED') throw new ApiRequestError(409, 'Application is already approved.')
      app.documents[slot] = fakeDocument(nextDocumentId++, slot, file.name, app) // latest per slot, like the real API
      app.status = mockStatus(app.documents)
      return copy(app) // the real API returns the whole application
    },

    async getApplication(applicationId) {
      await delay()
      return copy(find(applicationId))
    },

    async getReviewQueue() {
      await delay()
      return copy([...applications.values()].filter((a) => a.status === 'NEEDS_REVIEW'))
    },

    async submitReview(applicationId, body) {
      await delay()
      const app = find(applicationId)
      if (!body.reason.trim()) throw new ApiRequestError(400, 'A reason is required.')
      if (!body.reviewerName.trim()) throw new ApiRequestError(400, 'Reviewer name is required.')
      if (app.status !== 'NEEDS_REVIEW') throw new ApiRequestError(409, 'This application is not waiting for review.')
      app.status = body.decision === 'APPROVE' ? 'APPROVED' : 'NEW_DOCUMENT_REQUESTED'
      return copy(app)
    },
  }
}
