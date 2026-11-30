# TechTitans — HCL Campus Hackathon: Customer Onboarding

## Team

| Name | GitHub |
|---|---|
| Swayam Singh | [@swayamsingh2004](https://github.com/swayamsingh2004) |
| Raghav Chauhan | [@raghav-lab](https://github.com/raghav-lab) |
| Tanishk Goyal | [@Goyaltanishk-git](https://github.com/Goyaltanishk-git) |

## Status

**Stage 1 — Discover and Frame (complete, awaiting tag).** The sections below are filled in as each stage completes.

| Checkpoint | Evidence | Status |
|---|---|---|
| Initial setup | This README, `.gitignore`, `.env.example`, `CLAUDE.md` | Done |
| Stage 1 — problem framing | [`docs/01-problem-framing.md`](docs/01-problem-framing.md), tag `stage1-complete` | Done (tag pending) |
| Stage 2 — design | [`docs/02-design.md`](docs/02-design.md) + `docs/diagrams/`, tag `stage2-complete` | Pending |
| Build | Source code, tests, synthetic sample data | Pending |
| Final | Tag `hackathon-final` | Pending |

## Selected problem

**Supporting documents are checked too late in onboarding.** A customer uploads documents, but nobody checks them until a reviewer opens the case, often days later. Only then are problems found: an unreadable, wrong, out-of-date or mismatched document. The customer then gets a "further action required" request and has to resubmit. This causes rework for staff, delay for the customer, and a higher chance the customer abandons the application.

**Our response (detailed in Stage 2):** check documents at upload. AI *reads* the document and extracts key details. Deterministic rules *decide* whether it is acceptable. Unclear cases go to a *human reviewer*. The AI never approves or rejects a customer.

- **Sector:** sector-neutral (squad decision); fictional organisation serving individual customers.
- **Decided by:** the whole squad.
- Full framing, evidence and assumptions: [`docs/01-problem-framing.md`](docs/01-problem-framing.md).

## Parked candidate problems

| Problem | What it is | Why we parked it | Next step |
|---|---|---|---|
| **Reviewer prioritisation** | Every application gets the same full manual review in arrival order, so simple cases wait behind complex ones. | AI-influenced prioritisation risks bias against customers with uncommon names or non-standard documents. AI summaries could sway reviewers, so AI would decide in practice. The benefit cannot be shown without real queue data. | Measure the real case mix; pilot AI summaries without letting AI affect routing; monitor outcomes for bias. |
| **Unclear further-action messages** | Customers get vague messages ("please submit valid documentation") and do not know what to fix. | The AI role is thin, since good templates cover most of it. There is little to build or test, and the value needs real users to prove. Partly absorbed into our selected problem, whose instant feedback is a clear, specific message. | Test message clarity with real customers; extend clear messaging to non-document outcomes. |

## Solution summary

_TBD in Stage 2._

## Technology stack

_TBD — decided by the squad in Stage 2._ The prototype will include a user interface, a service/API layer, a data store, and an AI component.

## Setup

_TBD._ Configuration template: copy `.env.example` to `.env`. `LLM_MODE=mock` runs the app without network access or an API key. Never commit `.env`.

## Implemented vs simulated components

_TBD._

## Assumptions

_TBD._ All assumptions are labelled GIVEN / RESEARCHED / ASSUMED / HYPOTHESIS in the docs.

## Known limitations

_TBD._

## Testing

_TBD._ Test cases and results will be recorded in `docs/03-testing.md`.

## AI design note (AI inside the solution)

_TBD in Stage 2:_ model/service used, prompts and context, guardrails, evaluation results, known failure modes.

## How we used AI to build this

We used Claude Code as a coding assistant. [`CLAUDE.md`](CLAUDE.md) is the rulebook we gave it, and it is kept in the repository as evidence of how we directed and constrained it:

- **Humans decide:** the problem, scope, architecture, data model, libraries, business rules, and the role of the AI component. The assistant proposes options; the team chooses.
- **Delegated:** implementation inside an agreed design, in small steps, each explained by the assistant before it is accepted.
- **Checked by us:** every change is reviewed before commit, staged diffs are scanned for secrets, and tests are written alongside code.
- **Not delegated:** final decisions, merging pull requests, and release tags.

## Data

Synthetic data only. No real customer, employee, or personal data is used anywhere in this repository.
