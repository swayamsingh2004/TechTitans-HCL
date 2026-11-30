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

_TBD_ — diagram in `docs/diagrams/`.

## User journey

_TBD_

## Data model

_TBD_

## Business rules (deterministic)

_TBD_ — document types in scope, recency limits, name/address match rules, confidence threshold.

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
