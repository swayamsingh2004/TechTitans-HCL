import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import { ApiRequestError } from '../api/errors'
import type { ApplicationView, DocumentView, Slot } from '../api/types'

// Decision 31: images and scanned PDFs are read with OCR. Decision 22: 5 MB limit.
const ACCEPTED_TYPES = ['application/pdf', 'image/png', 'image/jpeg']
const MAX_BYTES = 5 * 1024 * 1024

const SLOTS: { slot: Slot; label: string }[] = [
  { slot: 'identity', label: 'Identity document' },
  { slot: 'address', label: 'Proof of address' },
]

/** Customer-friendly wording for each application status. */
const STATUS_TEXT: Record<ApplicationView['status'], string> = {
  AWAITING_DOCUMENTS: 'Waiting for your documents',
  FIX_NEEDED: 'Please fix the document(s) marked below',
  NEEDS_REVIEW: 'A team member is checking your documents',
  DOCUMENTS_ACCEPTED: 'Documents accepted — your application can proceed',
  APPROVED: 'Approved by our team',
  NEW_DOCUMENT_REQUESTED: 'Our team has asked for a new document',
}

function errorMessage(err: unknown): string {
  return err instanceof ApiRequestError ? err.message : 'Something went wrong. Please try again.'
}

/** One document's result. All text is rendered as React text, never as HTML. */
function DocumentResult({ doc }: { doc: DocumentView }) {
  if (doc.result === 'PASS') return <p className="result result--pass">Looks good</p>
  if (doc.result === 'FIX_NEEDED') {
    return (
      <div className="result result--fix">
        <strong>Please fix this document</strong>
        <ul>
          {doc.reasons.map((r, i) => (
            <li key={i}>{r.message}</li>
          ))}
        </ul>
      </div>
    )
  }
  return <p className="result result--review">A team member will check this.</p>
}

export function CustomerView() {
  const [application, setApplication] = useState<ApplicationView | null>(null)
  const [fullName, setFullName] = useState('')
  const [address, setAddress] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null) // which action is in progress

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy('form')
    try {
      setApplication(await api.createApplication({ fullName, address, dateOfBirth }))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  async function handleUpload(slot: Slot, file: File | undefined) {
    if (!application || !file) return
    setError('')
    // Quick client-side check for a friendlier message; the API checks the real file bytes.
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Only PDF, PNG or JPEG files are accepted.')
      return
    }
    if (file.size > MAX_BYTES) {
      setError('File is too large (maximum 5 MB).')
      return
    }
    setBusy(slot)
    try {
      setApplication(await api.uploadDocument(application.id, slot, file))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  if (!application) {
    return (
      <section className="card">
        <h2>Start your application</h2>
        <form onSubmit={handleCreate} className="form">
          <label>
            Full name
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={200} />
          </label>
          <label>
            Address
            <input value={address} onChange={(e) => setAddress(e.target.value)} required maxLength={500} />
          </label>
          <label>
            Date of birth
            <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} required />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" disabled={busy !== null}>
            {busy === 'form' ? 'Creating…' : 'Create application'}
          </button>
        </form>
      </section>
    )
  }

  return (
    <section className="card">
      <h2>Application #{application.id}</h2>
      <p className="status">
        Status: <strong>{STATUS_TEXT[application.status]}</strong>
      </p>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="slots">
        {SLOTS.map(({ slot, label }) => {
          const doc = application.documents[slot]
          return (
            <div key={slot} className="slot">
              <h3>{label}</h3>
              <label className="upload">
                {doc ? 'Upload a new file' : 'Upload file'} <small>(PDF, PNG or JPEG, max 5 MB)</small>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"
                  disabled={busy !== null || application.status === 'APPROVED'}
                  onChange={(e) => {
                    void handleUpload(slot, e.target.files?.[0])
                    e.target.value = '' // allow re-uploading the same file name
                  }}
                />
              </label>
              {busy === slot && <p>Checking your document…</p>}
              {doc && busy !== slot && <DocumentResult doc={doc} />}
            </div>
          )
        })}
      </div>
    </section>
  )
}
