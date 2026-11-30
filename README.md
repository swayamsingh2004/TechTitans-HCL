# TechTitans — HCL Campus Hackathon: Customer Onboarding

## Team

| Name | GitHub |
|---|---|
| Swayam Singh | [@swayamsingh2004](https://github.com/swayamsingh2004) |
| Raghav Chauhan | [@raghav-lab](https://github.com/raghav-lab) |
| Tanishk Goyal | [@Goyaltanishk-git](https://github.com/Goyaltanishk-git) |

## Status

**Stages 3 and 4 — Build, test and learn (complete).** UI, API, data store, OCR and live AI work end to end. 154 automated tests pass; results are in [`docs/03-testing.md`](docs/03-testing.md).

| Checkpoint | Evidence | Status |
|---|---|---|
| Initial setup | This README, `.gitignore`, `.env.example`, `CLAUDE.md` | Done |
| Stage 1 — problem framing | [`docs/01-problem-framing.md`](docs/01-problem-framing.md), tag `stage1-complete` | Done |
| Stage 2 — design | [`docs/02-design.md`](docs/02-design.md) + [`docs/diagrams/`](docs/diagrams/), tag `stage2-complete` | Done |
| Stage 3 — build | Source code, tests, synthetic sample data | Done |
| Stage 4 — test and learn | [`docs/03-testing.md`](docs/03-testing.md) | Done |
| Final | Tag `hackathon-final` | Pending |

## Selected problem

**Supporting documents are checked too late in onboarding.** A customer uploads documents, but nobody checks them until a reviewer opens the case, often days later. Only then are problems found: an unreadable, wrong, out-of-date or mismatched document. The customer then gets a "further action required" request and has to resubmit. This causes rework for staff, delay for the customer, and a higher chance the customer abandons the application.

**Our response:** check documents at upload. AI *reads* the document and extracts key details. Deterministic rules *decide* whether it is acceptable. Unclear cases go to a *human reviewer*. The AI never approves or rejects a customer.

- **Sector:** sector-neutral (squad decision); fictional organisation serving individual customers.
- **Decided by:** the whole squad.
- Full framing, evidence and assumptions: [`docs/01-problem-framing.md`](docs/01-problem-framing.md).

## Parked candidate problems

| Problem | What it is | Why we parked it | Next step |
|---|---|---|---|
| **Reviewer prioritisation** | Every application gets the same full manual review in arrival order, so simple cases wait behind complex ones. | AI-influenced prioritisation risks bias against customers with uncommon names or non-standard documents. AI summaries could sway reviewers, so AI would decide in practice. The benefit cannot be shown without real queue data. | Measure the real case mix; pilot AI summaries without letting AI affect routing; monitor outcomes for bias. |
| **Unclear further-action messages** | Customers get vague messages ("please submit valid documentation") and do not know what to fix. | The AI role is thin, since good templates cover most of it. There is little to build or test, and the value needs real users to prove. Partly absorbed into our selected problem, whose instant feedback is a clear, specific message. | Test message clarity with real customers; extend clear messaging to non-document outcomes. |

## Solution summary

**Check every supporting document the moment it is uploaded.** AI reads the document, deterministic rules decide, and a human reviews a document when the AI fails, a required field cannot be read, or the details do not match the application form.

![Architecture](docs/diagrams/architecture.png)

Each upload runs five steps in the API:

1. Validate the request (zod).
2. Get the text (plain code, not AI): the PDF's text layer with `pdf-parse`, or **OCR** with `tesseract.js` for PNG/JPEG images and scanned PDFs (decision 31).
3. AI (Groq, `openai/gpt-oss-120b`) turns the text into JSON fields, validated with zod.
4. Rules R1–R6 decide the result.
5. Save to SQLite and show the result immediately.

Each document gets one of three results:

| Result | Meaning | What happens |
|---|---|---|
| `PASS` | Document accepted | Application proceeds when all documents pass |
| `FIX_NEEDED` | Wrong type, too old, or expired | Customer is told exactly what to fix and re-uploads |
| `NEEDS_REVIEW` | AI failed, a field could not be read, or details differ from the form | A human reviewer decides and records a reason |

Full design: [`docs/02-design.md`](docs/02-design.md).

## Technology stack

| Layer | Choice |
|---|---|
| User interface | React + Vite + TypeScript |
| Service / API | Node.js + Express + TypeScript |
| Validation | zod (HTTP input and LLM output) |
| Data store | SQLite |
| Text extraction | `pdf-parse` (PDF text layer), `tesseract.js` (OCR for images and scanned PDFs, English) |
| AI | Groq API, model `openai/gpt-oss-120b` (decision 32, replaced Grok/xAI); `LLM_MODE=mock` for offline use and tests |
| Tests | Vitest + Supertest |

## Setup

Requires Node.js 22 or newer.

**1. API** (terminal 1):
```bash
cd server
npm install
LLM_MODE=mock npm run dev        # offline: simulated AI, no key needed
```
The API runs on `http://localhost:3001`, and its SQLite file is `server/data/onboarding.db`.

To use the real AI (Groq), copy `.env.example` to `.env` in the repo root and set `GROQ_API_KEY` and `LLM_MODE=live`. Then start the API with:
```bash
npx tsx --env-file=../.env src/index.ts
```
Never commit `.env`.

**2. Web UI** (terminal 2):
```bash
cd web
npm install
VITE_API_MODE=live npm run dev   # without this flag the UI shows simulated data
```
Open `http://localhost:5173`. If the header shows a "Mock API (simulated)" badge, the UI is not using the real API. The UI's dev proxy forwards `/api/...` to the API.

**3. Try it:** upload the synthetic PDFs in [`samples/`](samples/). The expected result for each one is listed in `samples/expected.json`. For OCR, try `12-id-image.png`, `13-id-photo.jpg` and `14-scanned-address.pdf` (all Priya Sharma, `12 Lakeview Road, Kothrud, Pune 411038`); they are generated from samples 01 and 02 by `node samples/make-image-samples.mjs`.

**Run the tests:**
```bash
cd server
npm test
```

## Implemented vs simulated components

| Component | Status |
|---|---|
| React UI (customer and reviewer views) | Implemented |
| Express API, validation, rules engine | Implemented |
| SQLite data store | Implemented (synthetic data only) |
| AI extraction via Groq | Implemented; depends on the external Groq API (live evaluation 50/50 fields on 10 synthetic samples) |
| Mock AI (`LLM_MODE=mock`) | Simulated |
| Login / authentication | Simulated by a role switch |
| Image / scanned-PDF reading (OCR) | Implemented (decision 31): PDF, PNG, JPEG; type checked from the file's bytes |
| Real organisational systems | Not connected |

## Assumptions

Key assumptions (full list, labelled GIVEN / RESEARCHED / ASSUMED / HYPOTHESIS, in [`docs/02-design.md`](docs/02-design.md#assumptions)):

- **ASSUMED:** two document types (identity, proof of address); proof of address within 3 months; identity document not expired. All configurable, not regulatory facts.
- **ASSUMED:** text-based PDFs only; PDF files are not stored, only extracted fields.
- **HYPOTHESIS:** many further-action requests are document problems detectable at upload, and instant feedback reduces resubmissions.

## Known limitations

- OCR is English only and was tested on clean synthetic images; blurry or angled photos may read badly (they go to review if fields are missing or don't match).
- OCR needs internet the first time (it downloads ~5 MB of English language data into `server/data/ocr-cache/`), then works offline.
- Live AI is a third-party service (Groq); synthetic data only is sent. If it fails, documents go to review.
- Login is simulated; no real authentication.
- All data is synthetic; extraction accuracy on real documents is untested.
- The prototype shows problems are detected at upload; it cannot prove real customers abandon less.
- AI extraction runs during the upload request; a production system would use a background queue (see [Scalability](docs/02-design.md#scalability)).

## Testing

Planned tests (see [`docs/02-design.md`](docs/02-design.md#test-approach)):

- **Test scenarios TS-01–TS-12:** happy path, date boundaries, name normalisation, fix-and-re-upload, reviewer decision, bias check, out-of-path case.
- **Negative test cases NT-01–NT-20:** invalid input, fake or oversized files, AI failures (malformed JSON, timeout, invented data), prompt injection, SQL injection, XSS, access control.

Results will be recorded in `docs/03-testing.md`. Run instructions will be added during the build.

## Security

Summary (full table in [`docs/02-design.md`](docs/02-design.md#security)):

- zod validation of all input and AI output.
- PDF header check and a 5 MB size limit; files parsed in memory, never stored.
- Parameterised SQL.
- React output escaping.
- Secrets only in `.env`.
- No personal data in logs.
- Security headers (`helmet`) and rate limiting on uploads.
- Simulated role check (`X-Role` header) on reviewer endpoints.
- Prompt-injection defence: the AI cannot decide anything.

## AI design note (AI inside the solution)

| Aspect | Design |
|---|---|
| Model / service | Groq API, `openai/gpt-oss-120b`, strict JSON schema, temperature 0; deterministic mock for tests |
| Role | Reads one document's text and returns fields. **Decides nothing** |
| Context it receives | Only that document's text and its slot. Not the application form or other customers' data |
| Guardrails | Delimited input with "treat as data" instruction; strict JSON validated by zod; `null` for unknown fields; 15 s timeout, 1 retry, then human review |
| Human review | Any AI failure, unreadable field, or mismatch with the form goes to a reviewer, who must record a reason |
| Evaluation | Live run: **50/50 fields correct on 10 synthetic PDFs** (incl. prompt injection, ambiguous document, names from different cultures), ~2 s per document. Details: [`docs/03-testing.md`](docs/03-testing.md). Small synthetic set — not evidence of accuracy on real documents |
| Known failure modes | No text layer (scans) → review; ambiguous documents → `null` fields → review; provider/key errors → review (seen before decision 32); a model answer not in strict JSON → review |

## How we used AI to build this

We used Claude Code as a coding assistant. [`CLAUDE.md`](CLAUDE.md) is the rulebook we gave it, and it is kept in the repository as evidence of how we directed and constrained it:

- **Humans decide:** the problem, scope, architecture, data model, libraries, business rules, and the role of the AI component. The assistant proposes options; the team chooses.
- **Delegated:** implementation inside an agreed design, in small steps, each explained by the assistant before it is accepted.
- **Checked by us:** every change is reviewed before commit, staged diffs are scanned for secrets, and tests are written alongside code.
- **Not delegated:** final decisions, merging pull requests, and release tags.

## Data

Synthetic data only. No real customer, employee, or personal data is used anywhere in this repository.
