import { describe, expect, it } from "vitest";

import {
  contentTypeOf,
  fileKindOf,
  fileProblem,
  formatBytes,
  isPathForJob,
  MAX_FILE_BYTES,
  newFileId,
  storagePathFor,
  thumbPathFor,
  uploadSummary,
} from "./rules";

const C = "11111111-1111-4111-8111-111111111111";
const J = "22222222-2222-4222-8222-222222222222";
const F = "33333333-3333-4333-8333-333333333333";

describe("file rules", () => {
  it("guesses a content type from the extension when the phone sends none", () => {
    expect(contentTypeOf("IMG_1.JPG", "")).toBe("image/jpeg");
    expect(contentTypeOf("claim.pdf", "")).toBe("application/pdf");
    expect(contentTypeOf("x.exe", "")).toBe("");
    expect(contentTypeOf("a.jpg", "image/png")).toBe("image/png");
  });

  it("classifies photos and documents, rejects others", () => {
    expect(fileKindOf("image/heic")).toBe("photo");
    expect(fileKindOf("application/pdf")).toBe("document");
    expect(fileKindOf("application/x-msdownload")).toBeNull();
    expect(fileKindOf("image/svg+xml")).toBeNull(); // SVG can carry scripts
  });

  it("explains why a file can't be uploaded", () => {
    expect(fileProblem("a.jpg", "image/jpeg", 1000)).toBeNull();
    expect(fileProblem("a.exe", "application/x-msdownload", 10)).toMatch(/isn't supported/);
    expect(fileProblem("big.jpg", "image/jpeg", MAX_FILE_BYTES + 1)).toMatch(/25 MB/);
    expect(fileProblem("e.pdf", "application/pdf", 0)).toMatch(/empty/);
  });

  it("builds tenant-scoped paths and only accepts its own shape", () => {
    expect(storagePathFor(C, J, F, "jpg")).toBe(`${C}/${J}/${F}.jpg`);
    expect(storagePathFor(C, J, F, "../x")).toBe(`${C}/${J}/${F}.bin`);
    expect(isPathForJob(storagePathFor(C, J, F, "pdf"), C, J)).toBe(true);
    expect(isPathForJob(thumbPathFor(C, J, F), C, J)).toBe(true);
    expect(isPathForJob(storagePathFor(C, J, F, "jpg"), C, F)).toBe(false);
    expect(isPathForJob(`${C}/${J}/../${F}.jpg`, C, J)).toBe(false);
    expect(isPathForJob(`${C}/${J}/other/${F}.jpg`, C, J)).toBe(false);
  });

  it("makes v4 UUIDs", () => {
    const id = newFileId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newFileId()).not.toBe(id);
  });

  it("formats sizes and upload summaries", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(3.5 * 1024 * 1024)).toBe("3.5 MB");
    expect(uploadSummary(1, 0)).toBe("Added 1 photo");
    expect(uploadSummary(3, 1)).toBe("Added 3 photos and 1 document");
    expect(uploadSummary(0, 2)).toBe("Added 2 documents");
  });
});
