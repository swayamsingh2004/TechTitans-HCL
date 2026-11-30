# 01 — Problem Framing

**Team:** TechTitans — Swayam Singh, Raghav Chauhan, Tanishk Goyal
**Stage:** 1 — Discover and Frame
**Sector:** Sector-neutral (decided by the whole squad). The organisation is fictional and offers services to individual customers, as described in the brief.

## Evidence labels

Every claim in this document is labelled:

| Label | Meaning (from the brief) |
|---|---|
| **GIVEN** | Information supplied in the challenge brief |
| **RESEARCHED** | Supported by a source we found (listed in [Sources](#sources)) |
| **ASSUMED** | A reasonable condition we chose to assume for the exercise |
| **HYPOTHESIS** | Something we believe may be true but would need validation |

---

## 1. Candidate problems

We looked at the onboarding journey in the brief (steps 1–7) and identified three candidate problems.

### Candidate A — Document problems are found late, causing rework and drop-off ✅ *Selected*

**What happens:** a customer uploads supporting documents (step 3). Nobody checks them until a reviewer opens the case (step 4). Problems are only found then: a document is unreadable, of the wrong type, out of date, or does not match the details on the application. The customer receives a request for further action (step 6) and has to come back and resubmit.

| | |
|---|---|
| **Who is affected** | Customers, who wait and then have to resubmit. Reviewers, who spend time on avoidable rework. The organisation, which loses applicants who give up. |
| **Why it matters** | Every late-found problem adds a full extra loop to the journey. A longer journey increases the chance the customer abandons it. |
| **What supports this** | **GIVEN:** the journey includes supporting documents (step 3), review (step 4) and "a request for further action" (step 6). Not every case follows the same path. <br>**RESEARCHED:** vendor surveys in financial services report high onboarding abandonment, with length of time as a leading reason [S1]. A majority of institutions report losing clients because onboarding is slow [S2]. A share of account openings need manual re-verification for reasons such as name mismatches and outdated address records [S3]. Many document upload failures are attributed to image quality issues rather than invalid documents, and vendors recommend telling the user so they can fix it in the same session [S4]. |
| **Assumed / unknown** | **ASSUMED:** documents are currently checked only after submission, by a person. **HYPOTHESIS:** a meaningful share of further-action requests are caused by document problems that could be detected at upload time. **Unknown:** the real proportion of rework caused by documents versus other causes in our fictional organisation. |

### Candidate B — Reviewers spend time on simple cases while complex ones wait

**What happens:** every application gets the same full manual review, in arrival order, so straightforward cases queue behind complex ones.

| | |
|---|---|
| **Who is affected** | Reviewers and operations teams. Customers with simple applications. |
| **Why it matters** | Reviewer time is the bottleneck, and slow decisions are linked to lost customers [S2]. |
| **What supports this** | **GIVEN:** information "may be reviewed or processed" (step 4), and the process may involve employees and internal teams. **RESEARCHED:** slow onboarding is reported as a cause of lost clients [S2]. |
| **Assumed / unknown** | **ASSUMED:** review is manual and first-in-first-out. **HYPOTHESIS:** most cases are simple and could be fast-tracked. **Unknown:** the real case mix and queue volumes. |

**Brief example (synthetic):** Anita applies at 9:00 with a complex case (name change, address abroad, extra documents), which takes 40 minutes to review. Rahul applies at 9:05 with a complete, matching case, which takes 3 minutes. Rahul's simple case waits behind Anita's, and the reviewer gives both the same full check.

**What the response would have been:** AI writes a short case summary for the reviewer. Deterministic rules split the queue into a fast lane and a careful lane. A human still makes every decision.

**Why we did not choose it:**
1. **Bias risk.** If AI influences who gets reviewed first, customers with uncommon names, foreign documents or unusual formats could be consistently flagged as "complex" and made to wait longer. We could not test for this fairly in the time available with synthetic data.
2. **AI could become the de facto decision-maker.** A summary saying "looks fine" may lead a busy reviewer to approve without checking. This blurs the line between what AI *recommends* and what it *decides*, which the brief asks us to keep clear.
3. **The benefit cannot be shown.** The value depends on the real case mix and queue volumes, which we do not have. A demo with a handful of synthetic cases would not show a convincing improvement.

### Candidate C — Customers do not understand "further action required" messages

**What happens:** outcome and further-action messages (step 6) are generic or full of jargon. Customers do not know what to do next, so they contact the organisation or give up.

| | |
|---|---|
| **Who is affected** | Customers mid-application, especially those less familiar with the process. Staff in assisted channels who field follow-up questions. |
| **Why it matters** | An unclear request adds delay even when the underlying problem is easy to fix. |
| **What supports this** | **GIVEN:** the customer "receives an outcome or a request for further action" (step 6). Onboarding can be digital or assisted. **RESEARCHED:** vendors recommend specific, actionable error guidance to reduce drop-off [S4]. |
| **Assumed / unknown** | **ASSUMED:** current messages are fixed templates chosen by reason code. **HYPOTHESIS:** clearer, specific messages reduce drop-off. **Unknown:** how customers actually interpret the current messages. |

**Brief example (synthetic):** a customer receives *"Your application requires further action. Please submit valid supporting documentation (Ref: DOC-ERR-04)."* They do not know which document is wrong, what is wrong with it, or what "valid" means. So they contact support, upload the wrong thing again, or give up.

**What the response would have been:** deterministic rules decide the reason (e.g. `ADDRESS_DOC_TOO_OLD`). AI turns it into a plain-language message: *"Your proof of address is older than allowed. Please upload a more recent one."* A human or an automated check confirms the message matches the reason code before it is sent.

**Why we did not choose it on its own:**
1. **The AI role is thin.** It is mostly rewording text. Well-written fixed templates per reason code could achieve most of the benefit without AI, which makes it hard to argue that AI adds real value here.
2. **Little to build and test.** There is minimal business logic, data model or meaningful test cases, which makes it weak on the API/data design and engineering-quality criteria.
3. **The value depends on human behaviour.** Whether clearer messages reduce drop-off can only be shown with real customers, not synthetic data.
4. **It is partly absorbed by Candidate A.** Our instant upload feedback *is* a clear, specific further-action message, so the core idea survives inside the selected problem.

---

## 2. Selected problem

> **Supporting documents are checked too late in the onboarding journey. Problems a customer could fix in minutes are only found days later by a reviewer. This causes rework for staff, delay for the customer, and a higher chance the customer abandons the application.**

**Decided by:** the whole squad (Swayam Singh, Raghav Chauhan, Tanishk Goyal).

### Why we chose it
- **It has a clear, valuable role for AI.** Supporting documents are unstructured, and reading them reliably is hard for plain code. AI can extract the key details.
- **The decision can stay deterministic.** Fixed, testable rules decide whether a document is acceptable, and a human reviews unclear cases. The AI only reads; it never approves or rejects a customer. The brief encourages this.
- **It can be tested.** There are clear expected outcomes for normal cases, edge cases and AI failure cases: wrong document type, out-of-date document, near-miss name, unreadable document, prompt injection inside a document.
- **It is a focused slice.** It covers journey steps 3–6 without redesigning the whole journey, and it fits the build time.
- **It absorbs Candidate C.** The instant feedback to the customer *is* a clear, specific further-action message.

### Who is affected
- **Customers**, who get immediate, specific feedback instead of a delayed request.
- **Reviewers**, who only see cases that really need human judgement.

### What outcome would indicate improvement
These would be measured in a real deployment. **HYPOTHESIS:** all of them improve.
- **First-time-right rate:** the share of applications whose documents are accepted without a further-action request.
- **Number of resubmission loops** per application.
- **Time from application start to decision.**
- **Manual review rate:** the share of cases a reviewer has to open.

**Limit of our prototype:** with synthetic data we can show that the system detects document problems at upload and routes unclear cases to a human. We **cannot** prove that real customers would fix problems faster or abandon less. That needs real usage data.

### What remains uncertain
- How accurate AI extraction is on real-world documents of varying quality. We will only test synthetic documents.
- Whether customers act on instant feedback, or abandon the application at that point.
- What share of real rework is caused by documents rather than other factors.
- Accessibility: customers who cannot easily produce or photograph documents may need the assisted channel.
- The specific acceptance rules (which document types, how recent, how close a name must match). These are not given in the brief and will be stated as assumptions in the design.

---

## 3. Parked problems and next steps

### How the candidates compare

| | A (selected) | B | C |
|---|---|---|---|
| **Is AI really needed?** | Yes: reading unstructured documents is hard for plain code | Partly: summaries help, but prioritisation is risky | Weak: templates cover most of it |
| **Does AI stay out of the decision?** | Yes: AI reads, rules decide, a human reviews unclear cases | Blurred: summaries can sway reviewers | Yes |
| **Bias risk** | Low, and testable | High, hard to test | Low |
| **Testable with synthetic data** | Yes: many clear cases | No: needs real volumes | Partly: needs real users |
| **Fits the build time** | Yes | Risky | Yes, but thin |

### Next steps for the parked problems

| Problem | Why parked | What we would do next |
|---|---|---|
| **B — Reviewer prioritisation** | AI-assisted prioritisation risks **bias**, e.g. unusual names or non-standard documents being consistently deprioritised. An AI case summary may also influence the reviewer's decision. Proving the benefit needs realistic queue volumes we do not have. | Measure the real case mix first. Pilot AI summaries for reviewers *without* letting AI affect routing, and monitor outcomes across customer groups for bias. |
| **C — Unclear further-action messages** | On its own, the AI value is thin (rewording text). It is **partly absorbed** into the selected problem, because our upload feedback is a clear, specific further-action message. | Test message clarity with real customers. Extend clear messaging to non-document outcomes. |

---

## Sources

All sources below are **vendor-published** (companies selling onboarding or identity products) and come from **financial services**. We treat them as indicative, not conclusive, for our sector-neutral framing. **To verify:** a team member must open each link and confirm the figures before they are quoted in the presentation.

- **[S1]** Signicat, *The Battle to Onboard* (consumer survey, Europe). Reports a rising share of consumers abandoning financial applications during onboarding, with time taken as a leading reason. https://www.signicat.com/the-battle-to-onboard-2022/abandonment-to-financial-service-onboarding-over-the-years
- **[S2]** Fenergo, *Financial Crime Industry Trends 2025* (survey of financial institution decision-makers), reported by Crowdfund Insider. Reports that a large majority of institutions lost clients due to slow or inefficient onboarding. https://www.crowdfundinsider.com/?p=254227
- **[S3]** Proof, *The Hidden Cost of Account Opening Rework*. Reports that a share of account openings need manual re-verification, citing causes such as name mismatches and outdated address records. https://proof.com/blog/the-hidden-cost-of-account-opening-rework-and-why-its-time-to-fix-it
- **[S4]** Shufti, *Reduce KYC drop-off: UX fixes*. Attributes many document upload failures to image quality issues, and recommends specific guidance so users can fix problems in the same session. https://shuftipro.com/blog/reduce-kyc-drop-off-ux-fixes/
