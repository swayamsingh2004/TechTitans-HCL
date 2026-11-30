import { describe, it, expect } from "vitest";
import request from "supertest";
import { detectKind } from "../src/app.js";
import { fakeJpeg, fakePdf, fakePng, makeApp, seenKinds, VALID_FORM } from "./helpers.js";

describe("detectKind (decision 31: real file type from its first bytes)", () => {
  it("recognises PDF, PNG and JPEG", () => {
    expect(detectKind(fakePdf("x"))).toBe("pdf");
    expect(detectKind(fakePng("x"))).toBe("png");
    expect(detectKind(fakeJpeg("x"))).toBe("jpeg");
  });

  it("rejects anything else, whatever its name", () => {
    expect(detectKind(Buffer.from("GIF89a..."))).toBeNull(); // GIF
    expect(detectKind(Buffer.from("MZ\x90\x00"))).toBeNull(); // Windows .exe
    expect(detectKind(Buffer.from([0x89, 0x50, 0x4e]))).toBeNull(); // truncated PNG header
    expect(detectKind(Buffer.alloc(0))).toBeNull(); // empty file
  });
});

describe("Image uploads", () => {
  async function upload(file: Buffer, filename: string) {
    const { app } = makeApp();
    await request(app).post("/applications").send(VALID_FORM);
    return request(app).post("/applications/1/documents").field("slot", "identity").attach("file", file, filename);
  }

  it("PNG photo of an ID is accepted and processed like a PDF", async () => {
    seenKinds.length = 0;
    const res = await upload(fakePng("VALID_ID"), "id-photo.png");
    expect(res.status).toBe(201);
    expect(res.body.documents.identity.result).toBe("PASS");
    expect(seenKinds).toEqual(["png"]); // the converter was told it is an image -> OCR path
  });

  it("JPEG photo of an ID is accepted", async () => {
    seenKinds.length = 0;
    const res = await upload(fakeJpeg("VALID_ID"), "id-photo.jpg");
    expect(res.status).toBe(201);
    expect(seenKinds).toEqual(["jpeg"]);
  });

  it("image where OCR finds no text -> NEEDS_REVIEW, AI not trusted with nothing", async () => {
    const res = await upload(fakePng("SCANNED"), "blank.png");
    expect(res.body.documents.identity.result).toBe("NEEDS_REVIEW");
    expect(res.body.documents.identity.reasons[0].rule).toBe("R5");
  });

  it("GIF (not supported) -> 400 with a clear message", async () => {
    const res = await upload(Buffer.from("GIF89a fake"), "id.gif");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/PDF, PNG or JPEG/);
  });

  it("a .exe renamed to .png is still rejected (content, not name)", async () => {
    const res = await upload(Buffer.from("MZ\x90\x00 not an image"), "innocent.png");
    expect(res.status).toBe(400);
  });
});
