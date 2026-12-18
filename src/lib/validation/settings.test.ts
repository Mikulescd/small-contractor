import { describe, expect, it } from "vitest";

import { docusignSchema, normalizeWebAddress, rolePermissionSchema, trainingLinkSchema } from "./settings";

describe("normalizeWebAddress", () => {
  it("adds https when it's missing", () => {
    expect(normalizeWebAddress(" training.example.com/course ")).toBe("https://training.example.com/course");
    expect(normalizeWebAddress("http://a.example")).toBe("http://a.example/");
  });
  it("refuses anything that isn't a web address", () => {
    const bad = [
      "javascript:alert(1)",
      "javascript://x.com/%0aalert(1)",
      "ftp://a.example",
      "hello",
      "two words.com",
      "https://u:p@a.example",
    ];
    for (const b of bad) expect(normalizeWebAddress(b), b).toBeNull();
  });
  it("lets the link be cleared", () => {
    expect(trainingLinkSchema.safeParse({ url: "" }).success).toBe(true);
  });
});

it("only sales and office can be limited to their own jobs", () => {
  const ok = (role: string) =>
    rolePermissionSchema.safeParse({ role, permission: "view_all_jobs", allowed: true }).success;
  expect(["sales", "office", "crew", "admin", "owner"].filter(ok)).toEqual(["sales", "office"]);
});

describe("docusignSchema", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  const base = { environment: "demo", accountId: id, integrationKey: id, userId: id };
  it("accepts a blank key (keep the saved one) or a whole one", () => {
    expect(docusignSchema.safeParse({ ...base, privateKey: "" }).success).toBe(true);
    const key = "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----\n";
    expect(docusignSchema.safeParse({ ...base, privateKey: key }).success).toBe(true);
  });
  it("refuses partial keys and ids", () => {
    expect(docusignSchema.safeParse({ ...base, privateKey: "abc" }).success).toBe(false);
    expect(docusignSchema.safeParse({ ...base, accountId: "123", privateKey: "" }).success).toBe(false);
  });
});
