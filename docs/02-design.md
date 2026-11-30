# 02 — Design

**Team:** TechTitans — Swayam Singh, Raghav Chauhan, Tanishk Goyal
**Stage:** 2 — Design (in progress)
**Problem:** supporting documents are checked too late in onboarding (see [01-problem-framing.md](01-problem-framing.md)).

> Sections marked _TBD_ are completed during Stage 2.

## Technology choices

| Layer | Choice | Why |
|---|---|---|
| User interface | React + Vite + TypeScript | Common, well-documented; same language as the API |
| Service / API | Node.js + Express + TypeScript | Simple, explicit routing gives a clearly separate API layer |
| Validation | zod | One schema library for HTTP request bodies **and** LLM output (LLM output is untrusted input) |
| Data store | SQLite | A single file, nothing to install; real SQL, so the data model is visible |
| Tests | Vitest (unit) + Supertest (API) | Fast and TypeScript-native |
| AI component | Grok via the xAI API, with `LLM_MODE=mock` | Squad choice. Mock mode lets the app and tests run without network or an API key |
| Documents (demo) | Simple synthetic PDFs | Realistic enough for a demo while keeping extraction reliable |
| PDF text extraction | `pdf-parse` (in the API) | Plain code turns PDF into text, so we control exactly what the AI sees. Text-based PDFs only |

## Architecture

![Architecture](diagrams/architecture.svg)

The architecture has three parts. A **React UI** has a Customer view and a Reviewer view. An **Express API** holds all the logic. **SQLite** stores the data. Inside the API, one upload goes through five steps in a fixed order:

1. **Validate the request** with zod: file type, size, slot, application id.
2. **Extract text** from the PDF with `pdf-parse`. This is plain code, not AI.
3. **AI extraction:** the text, wrapped in delimiters, goes to Grok (or the mock), which returns JSON fields. That JSON is **validated with zod**. A timeout, at most one retry, and any failure gives `NEEDS_REVIEW`. An AI failure never crashes the request.
4. **Rules engine:** pure functions R1–R6 decide `PASS` / `FIX_NEEDED` / `NEEDS_REVIEW`.
5. **Save** the extracted fields and rule results to SQLite, and return the result to the customer immediately.

**Simulated (labelled as such):** login. The UI has a role switch instead of authentication. The data store is real SQLite, but it holds synthetic data only. The AI is real Grok in `LLM_MODE=live` and a deterministic mock in `LLM_MODE=mock`.

## User journey

1. **Customer** fills in the form: full name, address, date of birth. This creates the application.
2. **Customer** uploads an identity PDF and a proof-of-address PDF.
3. **System** checks each document at upload and shows the result straight away:
   - `PASS`: "looks good"
   - `FIX_NEEDED`: a specific message, e.g. "Your proof of address is older than 3 months — please upload a newer one." The customer re-uploads.
   - `NEEDS_REVIEW`: "A team member will check this."
4. **Outcome**, per rule R6:
   - all `PASS`: documents accepted, the application proceeds
   - any `FIX_NEEDED`: the customer fixes it first. **If a document is also `NEEDS_REVIEW`, the case goes to review only after the customer's fixes**, so a reviewer never works on an incomplete case.
   - only `NEEDS_REVIEW` remaining: the application goes to the reviewer queue
5. **Reviewer** sees the form details and the extracted fields side by side, with the failed rule and its reason. They choose `APPROVE` or `REQUEST_NEW_DOCUMENT` and **must give a reason**.

## API

| Method + path | Role | Purpose |
|---|---|---|
| `POST /applications` | Customer | Create an application from the form (name, address, date of birth) |
| `POST /applications/:id/documents` | Customer | Upload a PDF for slot `identity` or `address`; runs extraction + rules; returns the result immediately |
| `GET /applications/:id` | Customer | Status, per-document results, and fix messages |
| `GET /review-queue` | Reviewer | Applications waiting for human review |
| `POST /applications/:id/review` | Reviewer | Record a human decision (`APPROVE` / `REQUEST_NEW_DOCUMENT`) with a mandatory reason |

All request bodies are validated with zod at the boundary. Invalid input returns `400` with a clear message.

## Data model

| Table | Fields | Notes |
|---|---|---|
| `applications` | id, full_name, address, date_of_birth, status, created_at | One row per onboarding application |
| `documents` | id, application_id, slot (`identity`/`address`), extracted_json, rule_result, reasons, uploaded_at | One row per upload. A re-upload adds a new row, so the history is kept |
| `review_decisions` | id, application_id, reviewer_name, decision, reason, decided_at | An audit trail of every human decision |

**We do not store the PDF files**, only the extracted fields and results. **ASSUMED:** this keeps less sensitive data, which is privacy by design. The trade-off is that a reviewer cannot re-open the original file.

## Business rules (deterministic)

The rules are plain, pure functions: no AI, no I/O, and the submission date is passed in as a parameter. **The AI never applies these rules. It only supplies the extracted fields they check.** All thresholds are **ASSUMED**, since the brief gives none. They are configurable, not regulatory facts.

**Per-document result:** `PASS` · `FIX_NEEDED` (the customer can fix it themselves) · `NEEDS_REVIEW` (a human decides).

| # | Rule | Check | Result if it fails |
|---|---|---|---|
| R1 | Document type | Exactly two types in scope: one **identity document** and one **proof-of-address document**. The uploaded document must be the type requested for that slot | `FIX_NEEDED` — "wrong document type" |
| R2 | Proof-of-address recency | Issue date is within the last **3 months** of the submission date | `FIX_NEEDED` — "too old, upload one issued in the last 3 months" |
| R3 | Identity document expiry | Expiry date is **on or after** the submission date | `FIX_NEEDED` — "document has expired" |
| R4 | Name / address match | Compared with the application form **after normalisation** (case, extra spaces, punctuation). An exact match passes; **any** difference fails | `NEEDS_REVIEW` — differences can be legitimate (e.g. a name change, initials), so a human decides |
| R5 | Extraction completeness | Every required field is present and well-formed (e.g. a valid date). **No AI self-reported confidence score is used** | `NEEDS_REVIEW` — "could not read reliably" |
| R6 | Application outcome | All documents `PASS` → **documents accepted, application proceeds**. Any `FIX_NEEDED` → the customer is told immediately what to fix. Any `NEEDS_REVIEW` → the application goes to the reviewer queue | — |

**Rule order per document:** R5 (can we trust the fields?), then R1 (right type?), then R2/R3 (in date?), then R4 (matches the form?). A document whose fields are incomplete is never checked against the date rules on guessed values.

If one document is `FIX_NEEDED` and another is `NEEDS_REVIEW`, the customer fixes theirs first, then the case goes to review (decision 18).

## AI design

_TBD_ — role, data and context it receives, guardrails, human-in-the-loop points, failure handling.

## Assumptions

_TBD_ — labelled GIVEN / RESEARCHED / ASSUMED / HYPOTHESIS.

## Test approach

_TBD_

## Decision log

| # | Decision | Options considered | Chosen | Decided by |
|---|---|---|---|---|
| 1 | Repository location | Use `raghav-lab/HCLhackathon`; create a new repo | New public repo `swayamsingh2004/TechTitans-Hackathon` | Swayam Singh |
| 2 | AI attribution in commits | Keep co-author trailers; drop them and document AI use instead | Drop trailers; AI-assisted practice documented via `CLAUDE.md` and the README | Swayam Singh |
| 3 | Problem to solve | A: late document checks; B: reviewer prioritisation; C: unclear further-action messages | A — late document checks (B parked, C partly absorbed) | Whole squad |
| 4 | Sector | Sector-neutral; named sector (e.g. retail banking) | Sector-neutral | Whole squad |
| 5 | Tech stack | A: TypeScript (React + Express); B: Python FastAPI + React; C: Next.js full-stack | A — TypeScript, React + Express, zod, SQLite, Vitest | Whole squad |
| 6 | LLM provider | Claude; OpenAI; Grok; local model | Grok (xAI API) | Whole squad |
| 7 | Document format in demo | Simple PDFs / text; images (needs vision model) | Simple synthetic PDFs | Whole squad |
| 8 | PDF text extraction | 1: backend extracts text with a library, Grok reads text only; 2: send whole PDF to Grok; 3: plain `.txt` files, no PDF | 1 — `pdf-parse` in the API extracts text; only that text (delimited) is sent to Grok. Dependency `pdf-parse` approved. Limitation: text-based PDFs only, no scans | Swayam Singh |
| 9 | R1 Document types in scope | Two types (ID + proof of address); one type only | Two types | Whole squad |
| 10 | R2 Proof-of-address recency | 3 months; 6 months | 3 months (ASSUMED, configurable) | Whole squad |
| 11 | R3 ID expiry | Not expired on submission date; grace period | Not expired on submission date | Whole squad |
| 12 | R4 Name/address mismatch | Normalised exact match, else NEEDS_REVIEW; fuzzy match; any difference FIX_NEEDED | Normalised exact match, else NEEDS_REVIEW | Whole squad |
| 13 | R5 "Could not read" signal | Field completeness/validity; LLM self-reported confidence cutoff | Field completeness/validity (self-reported confidence rejected as unreliable) | Whole squad |
| 14 | R6 Application outcome | Auto-proceed when all PASS, else fix/review; every case to a human | Auto-proceed when all PASS; FIX_NEEDED to customer; NEEDS_REVIEW to reviewer | Whole squad |
| 15 | Architecture | React UI + Express API (extract → AI → validate → rules → save) + SQLite; role switch instead of login | As proposed | Whole squad |
| 16 | API contract | 5 endpoints (create, upload, status, review queue, review decision) | As proposed | Whole squad |
| 17 | Data model / PDF storage | 3 tables; store PDFs or extracted fields only | 3 tables; extracted fields only, no PDF files stored | Whole squad |
| 18 | FIX_NEEDED + NEEDS_REVIEW together | Customer fixes first then review; review first; both in parallel | Customer fixes first, then review | Whole squad |
