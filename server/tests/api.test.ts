import { describe, it, expect } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { countReviewDecisions } from "../src/repository.js";
import { fakePdf, makeApp, VALID_FORM } from "./helpers.js";

async function createApplication(app: Express, form: object = VALID_FORM) {
  return request(app).post("/applications").send(form);
}

function uploadDoc(app: Express, id: number | string, slot: string, file: Buffer, filename = "doc.pdf") {
  return request(app).post(`/applications/${id}/documents`).field("slot", slot).attach("file", file, filename);
}

describe("POST /applications", () => {
  it("creates an application in AWAITING_DOCUMENTS", async () => {
    const { app } = makeApp();
    const res = await createApplication(app);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, fullName: "Priya Sharma", status: "AWAITING_DOCUMENTS", documents: {} });
  });

  it("trims whitespace from form values", async () => {
    const { app } = makeApp();
    const res = await createApplication(app, { ...VALID_FORM, fullName: "  Priya Sharma  " });
    expect(res.body.fullName).toBe("Priya Sharma");
  });

  it("NT-01: missing fullName -> 400, nothing saved", async () => {
    const { app } = makeApp();
    const { fullName: _omit, ...noName } = VALID_FORM;
    const res = await createApplication(app, noName);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/fullName/);
    expect((await request(app).get("/applications/1")).status).toBe(404);
  });

  it("NT-01: blank fullName (spaces only) -> 400", async () => {
    const { app } = makeApp();
    expect((await createApplication(app, { ...VALID_FORM, fullName: "   " })).status).toBe(400);
  });

  it("NT-02: invalid date of birth -> 400", async () => {
    const { app } = makeApp();
    expect((await createApplication(app, { ...VALID_FORM, dateOfBirth: "yesterday" })).status).toBe(400);
    expect((await createApplication(app, { ...VALID_FORM, dateOfBirth: "2026-02-30" })).status).toBe(400);
  });

  it("malformed JSON body -> 400, no stack trace", async () => {
    const { app } = makeApp();
    const res = await request(app).post("/applications").set("Content-Type", "application/json").send("{bad json");
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.ts/);
  });
});

describe("POST /applications/:id/documents — expected path", () => {
  it("TS-01: valid ID + valid address -> both PASS, DOCUMENTS_ACCEPTED", async () => {
    const { app } = makeApp();
    await createApplication(app);
    const first = await uploadDoc(app, 1, "identity", fakePdf("VALID_ID"));
    expect(first.status).toBe(201);
    expect(first.body.status).toBe("AWAITING_DOCUMENTS");
    expect(first.body.documents.identity.result).toBe("PASS");

    const second = await uploadDoc(app, 1, "address", fakePdf("VALID_ADDRESS"));
    expect(second.body.documents.address.result).toBe("PASS");
    expect(second.body.status).toBe("DOCUMENTS_ACCEPTED");
  });

  it("TS-03 + TS-08: old address -> FIX_NEEDED with message; re-upload -> PASS", async () => {
    const { app } = makeApp();
    await createApplication(app);
    await uploadDoc(app, 1, "identity", fakePdf("VALID_ID"));

    const bad = await uploadDoc(app, 1, "address", fakePdf("OLD_ADDRESS"));
    expect(bad.body.status).toBe("FIX_NEEDED");
    expect(bad.body.documents.address.reasons[0].message).toMatch(/last 3 months/);

    const fixed = await uploadDoc(app, 1, "address", fakePdf("VALID_ADDRESS"));
    expect(fixed.body.status).toBe("DOCUMENTS_ACCEPTED");
    expect(fixed.body.documents.address.result).toBe("PASS"); // latest upload wins
  });

  it("TS-07: name with an initial -> NEEDS_REVIEW -> appears in the review queue", async () => {
    const { app } = makeApp();
    await createApplication(app);
    await uploadDoc(app, 1, "identity", fakePdf("INITIAL_NAME_ID"));
    const res = await uploadDoc(app, 1, "address", fakePdf("VALID_ADDRESS"));
    expect(res.body.status).toBe("NEEDS_REVIEW");

    const queue = await request(app).get("/review-queue").set("X-Role", "reviewer");
    expect(queue.status).toBe(200);
    expect(queue.body).toHaveLength(1);
    expect(queue.body[0].documents.identity.reasons[0].rule).toBe("R4");
  });
});

describe("POST /applications/:id/documents — negative cases", () => {
  it("NT-03: unknown application -> 404", async () => {
    const { app } = makeApp();
    expect((await uploadDoc(app, 9999, "identity", fakePdf("VALID_ID"))).status).toBe(404);
  });

  it("invalid id ('abc') -> 400", async () => {
    const { app } = makeApp();
    expect((await uploadDoc(app, "abc", "identity", fakePdf("VALID_ID"))).status).toBe(400);
  });

  it("NT-04: invalid slot -> 400", async () => {
    const { app } = makeApp();
    await createApplication(app);
    expect((await uploadDoc(app, 1, "passport_photo", fakePdf("VALID_ID"))).status).toBe(400);
  });

  it("no file attached -> 400", async () => {
    const { app } = makeApp();
    await createApplication(app);
    const res = await request(app).post("/applications/1/documents").field("slot", "identity");
    expect(res.status).toBe(400);
  });

  it("NT-05: non-PDF renamed to .pdf -> 400 (checks content, not name)", async () => {
    const { app } = makeApp();
    await createApplication(app);
    const exe = Buffer.from("MZ\x90\x00 this is not a pdf");
    const res = await uploadDoc(app, 1, "identity", exe, "innocent.pdf");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/PDF/);
  });

  it("NT-06: file over 5 MB -> 413", async () => {
    const { app } = makeApp();
    await createApplication(app);
    const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(5 * 1024 * 1024 + 1, "a")]);
    expect((await uploadDoc(app, 1, "identity", big)).status).toBe(413);
  });

  it("NT-07: corrupt PDF -> NEEDS_REVIEW, no crash", async () => {
    const { app } = makeApp();
    await createApplication(app);
    const res = await uploadDoc(app, 1, "identity", fakePdf("CORRUPT"));
    expect(res.status).toBe(201);
    expect(res.body.documents.identity.result).toBe("NEEDS_REVIEW");
    expect(res.body.documents.identity.extracted).toBeNull();
  });

  it("NT-08: scanned PDF with no text -> NEEDS_REVIEW, AI not called", async () => {
    let aiCalled = false;
    const { app } = makeApp({
      extractFields: async () => {
        aiCalled = true;
        return { ok: false, reason: "INVALID_OUTPUT" };
      },
    });
    await createApplication(app);
    const res = await uploadDoc(app, 1, "identity", fakePdf("SCANNED"));
    expect(res.body.documents.identity.result).toBe("NEEDS_REVIEW");
    expect(aiCalled).toBe(false);
  });

  it("NT-12: AI timeout -> NEEDS_REVIEW, request still succeeds", async () => {
    const { app } = makeApp();
    await createApplication(app);
    const res = await uploadDoc(app, 1, "identity", fakePdf("AI_TIMEOUT"));
    expect(res.status).toBe(201);
    expect(res.body.documents.identity.result).toBe("NEEDS_REVIEW");
  });

  it("AI module breaks its contract and throws -> NEEDS_REVIEW, no crash", async () => {
    const { app } = makeApp();
    await createApplication(app);
    const res = await uploadDoc(app, 1, "identity", fakePdf("AI_THROWS"));
    expect(res.status).toBe(201);
    expect(res.body.documents.identity.result).toBe("NEEDS_REVIEW");
  });

  it("upload to an approved application -> 409", async () => {
    const { app } = makeApp();
    await createApplication(app);
    await uploadDoc(app, 1, "identity", fakePdf("INITIAL_NAME_ID"));
    await uploadDoc(app, 1, "address", fakePdf("VALID_ADDRESS"));
    await request(app)
      .post("/applications/1/review")
      .set("X-Role", "reviewer")
      .send({ decision: "APPROVE", reason: "Initial matches full name on file", reviewerName: "Reviewer A" });
    expect((await uploadDoc(app, 1, "identity", fakePdf("VALID_ID"))).status).toBe(409);
  });

  it("rate limit: too many uploads -> 429", async () => {
    const { app } = makeApp({ uploadsPerMinute: 2 });
    await createApplication(app);
    await uploadDoc(app, 1, "identity", fakePdf("VALID_ID"));
    await uploadDoc(app, 1, "identity", fakePdf("VALID_ID"));
    expect((await uploadDoc(app, 1, "identity", fakePdf("VALID_ID"))).status).toBe(429);
  });
});

describe("GET /applications/:id", () => {
  it("returns the application with its latest documents", async () => {
    const { app } = makeApp();
    await createApplication(app);
    await uploadDoc(app, 1, "identity", fakePdf("VALID_ID"));
    const res = await request(app).get("/applications/1");
    expect(res.status).toBe(200);
    expect(res.body.documents.identity.extracted.fullName).toBe("Priya Sharma");
  });

  it("unknown id -> 404", async () => {
    const { app } = makeApp();
    expect((await request(app).get("/applications/42")).status).toBe(404);
  });
});

describe("Reviewer endpoints", () => {
  async function appWithCaseInReview() {
    const made = makeApp();
    await createApplication(made.app);
    await uploadDoc(made.app, 1, "identity", fakePdf("INITIAL_NAME_ID"));
    await uploadDoc(made.app, 1, "address", fakePdf("VALID_ADDRESS"));
    return made;
  }

  it("NT-17: review queue without reviewer role -> 403", async () => {
    const { app } = makeApp();
    expect((await request(app).get("/review-queue")).status).toBe(403);
    expect((await request(app).get("/review-queue").set("X-Role", "customer")).status).toBe(403);
  });

  it("NT-17: review decision without reviewer role -> 403", async () => {
    const { app } = await appWithCaseInReview();
    const res = await request(app)
      .post("/applications/1/review")
      .send({ decision: "APPROVE", reason: "ok", reviewerName: "X" });
    expect(res.status).toBe(403);
  });

  it("TS-10: reviewer approves with a reason -> APPROVED, decision stored, queue empty", async () => {
    const { app, db } = await appWithCaseInReview();
    const res = await request(app)
      .post("/applications/1/review")
      .set("X-Role", "reviewer")
      .send({ decision: "APPROVE", reason: "Initial matches full name on file", reviewerName: "Reviewer A" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("APPROVED");
    expect(countReviewDecisions(db, 1)).toBe(1);
    expect((await request(app).get("/review-queue").set("X-Role", "reviewer")).body).toHaveLength(0);
  });

  it("reviewer requests a new document -> NEW_DOCUMENT_REQUESTED", async () => {
    const { app } = await appWithCaseInReview();
    const res = await request(app)
      .post("/applications/1/review")
      .set("X-Role", "reviewer")
      .send({ decision: "REQUEST_NEW_DOCUMENT", reason: "Name cannot be confirmed", reviewerName: "Reviewer A" });
    expect(res.body.status).toBe("NEW_DOCUMENT_REQUESTED");
  });

  it("NT-16: review without a reason -> 400, nothing stored", async () => {
    const { app, db } = await appWithCaseInReview();
    const res = await request(app)
      .post("/applications/1/review")
      .set("X-Role", "reviewer")
      .send({ decision: "APPROVE", reason: "   ", reviewerName: "Reviewer A" });
    expect(res.status).toBe(400);
    expect(countReviewDecisions(db, 1)).toBe(0);
  });

  it("invalid decision value -> 400", async () => {
    const { app } = await appWithCaseInReview();
    const res = await request(app)
      .post("/applications/1/review")
      .set("X-Role", "reviewer")
      .send({ decision: "REJECT_FOREVER", reason: "x", reviewerName: "Reviewer A" });
    expect(res.status).toBe(400);
  });

  it("reviewing an application that is not in review -> 409", async () => {
    const { app } = makeApp();
    await createApplication(app);
    const res = await request(app)
      .post("/applications/1/review")
      .set("X-Role", "reviewer")
      .send({ decision: "APPROVE", reason: "x", reviewerName: "Reviewer A" });
    expect(res.status).toBe(409);
  });
});

describe("Security", () => {
  it("NT-18: SQL injection text is stored as plain text, tables intact", async () => {
    const { app } = makeApp();
    const evil = "x'); DROP TABLE applications;--";
    const res = await createApplication(app, { ...VALID_FORM, fullName: evil });
    expect(res.status).toBe(201);
    const again = await request(app).get("/applications/1");
    expect(again.body.fullName).toBe(evil);
    expect((await createApplication(app)).status).toBe(201); // table still exists
  });

  it("NT-19: script text is returned as data in JSON (UI must render it as text)", async () => {
    const { app } = makeApp();
    const res = await createApplication(app, { ...VALID_FORM, fullName: "<script>alert(1)</script>" });
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body.fullName).toBe("<script>alert(1)</script>");
  });

  it("security headers are set (helmet)", async () => {
    const { app } = makeApp();
    const res = await request(app).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("CORS allows only the configured web origin", async () => {
    const { app } = makeApp({ webOrigin: "http://localhost:5173" });
    const allowed = await request(app).get("/health").set("Origin", "http://localhost:5173");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    const other = await request(app).get("/health").set("Origin", "http://evil.example");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("unknown route -> 404 JSON", async () => {
    const { app } = makeApp();
    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });
});
