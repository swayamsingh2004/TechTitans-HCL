import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api/client'
import { ApiRequestError } from '../api/errors'
import type { ApplicationView, DocumentView, ReviewDecisionRequest, Slot } from '../api/types'

const SLOT_LABELS: Record<Slot, string> = { identity: 'Identity document', address: 'Proof of address' }

function errorMessage(err: unknown): string {
  return err instanceof ApiRequestError ? err.message : 'Something went wrong. Please try again.'
}

/** Shows "—" for a field the AI could not find (null), so a gap is visible, not hidden. */
function show(value: string | null | undefined): string {
  return value ?? '—'
}

/** Extracted fields + rule reasons for one document. Rendered as plain text only. */
function DocumentPanel({ slot, doc }: { slot: Slot; doc: DocumentView | undefined }) {
  return (
    <div className="slot">
      <h4>{SLOT_LABELS[slot]}</h4>
      {!doc ? (
        <p>Not uploaded.</p>
      ) : (
        <>
          <p>
            Result: <strong>{doc.result}</strong>
          </p>
          {doc.reasons.length > 0 && (
            <ul>
              {doc.reasons.map((r, i) => (
                <li key={i}>
                  <strong>{r.rule}:</strong> {r.message}
                </li>
              ))}
            </ul>
          )}
          {doc.extracted ? (
            <dl className="fields">
              <dt>Type</dt>
              <dd>{show(doc.extracted.documentType)}</dd>
              <dt>Name</dt>
              <dd>{show(doc.extracted.fullName)}</dd>
              <dt>Address</dt>
              <dd>{show(doc.extracted.address)}</dd>
              <dt>Issue date</dt>
              <dd>{show(doc.extracted.issueDate)}</dd>
              <dt>Expiry date</dt>
              <dd>{show(doc.extracted.expiryDate)}</dd>
            </dl>
          ) : (
            <p>The document could not be read (no extracted fields).</p>
          )}
        </>
      )}
    </div>
  )
}

export function ReviewerView() {
  const [queue, setQueue] = useState<ApplicationView[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [reviewerName, setReviewerName] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)

  async function loadQueue() {
    setLoading(true)
    setError('')
    try {
      setQueue(await api.getReviewQueue())
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadQueue()
  }, [])

  const selected = queue.find((a) => a.id === selectedId) ?? null

  async function decide(decision: ReviewDecisionRequest['decision'], e?: FormEvent) {
    e?.preventDefault()
    if (!selected) return
    setError('')
    setNotice('')
    // Mandatory reason and name — checked here for a quick message; the API enforces it too.
    if (!reviewerName.trim() || !reason.trim()) {
      setError('Reviewer name and reason are required.')
      return
    }
    setLoading(true)
    try {
      await api.submitReview(selected.id, { decision, reason, reviewerName })
      setNotice(`Application #${selected.id}: ${decision === 'APPROVE' ? 'approved' : 'new document requested'}.`)
      setSelectedId(null)
      setReason('')
      await loadQueue()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="card">
      <div className="queue-header">
        <h2>Review queue</h2>
        <button type="button" onClick={() => void loadQueue()} disabled={loading}>
          Refresh
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="result result--pass">{notice}</p>}

      {queue.length === 0 ? (
        <p>{loading ? 'Loading…' : 'No applications are waiting for review.'}</p>
      ) : (
        <ul className="queue">
          {queue.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                className="queue__item"
                aria-pressed={a.id === selectedId}
                onClick={() => setSelectedId(a.id)}
              >
                #{a.id} — {a.fullName}
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div className="review">
          <h3>Application #{selected.id}</h3>
          <div className="side-by-side">
            <div className="slot">
              <h4>Form details (from the customer)</h4>
              <dl className="fields">
                <dt>Name</dt>
                <dd>{selected.fullName}</dd>
                <dt>Address</dt>
                <dd>{selected.address}</dd>
                <dt>Date of birth</dt>
                <dd>{selected.dateOfBirth}</dd>
              </dl>
            </div>
            <DocumentPanel slot="identity" doc={selected.documents.identity} />
            <DocumentPanel slot="address" doc={selected.documents.address} />
          </div>

          <form className="review-form" onSubmit={(e) => void decide('APPROVE', e)}>
            <label>
              Reviewer name
              <input value={reviewerName} onChange={(e) => setReviewerName(e.target.value)} required maxLength={200} />
            </label>
            <label>
              Reason (required)
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={1000} rows={3} />
            </label>
            <div className="actions">
              <button type="submit" disabled={loading}>
                Approve
              </button>
              <button type="button" className="secondary" disabled={loading} onClick={() => void decide('REQUEST_NEW_DOCUMENT')}>
                Request new document
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
