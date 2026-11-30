# TechTitans — HCL Campus Hackathon: Customer Onboarding

## Team

| Name | GitHub |
|---|---|
| Swayam Singh | [@swayamsingh2004](https://github.com/swayamsingh2004) |
| Raghav Chauhan | [@raghav-lab](https://github.com/raghav-lab) |
| Tanishk Goyal | [@Goyaltanishk-git](https://github.com/Goyaltanishk-git) |

## Status

**Stage 1 — Discover and Frame (in progress).** The sections below are filled in as each stage completes.

| Checkpoint | Evidence | Status |
|---|---|---|
| Initial setup | This README, `.gitignore`, `.env.example`, `CLAUDE.md` | Done |
| Stage 1 — problem framing | [`docs/01-problem-framing.md`](docs/01-problem-framing.md), tag `stage1-complete` | Pending |
| Stage 2 — design | [`docs/02-design.md`](docs/02-design.md) + `docs/diagrams/`, tag `stage2-complete` | Pending |
| Build | Source code, tests, synthetic sample data | Pending |
| Final | Tag `hackathon-final` | Pending |

## Selected problem

_TBD in Stage 1._

## Parked candidate problems

_TBD in Stage 1 — each with why it was parked and what we would do next._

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
