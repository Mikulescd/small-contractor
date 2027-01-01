import { describe, expect, it } from "vitest";

import { missingForContract, outOfPocketCents, type ReadyInput } from "./ready";

const ready: ReadyInput = {
  customer: { name: "Hal", phone: "8015550100", email: "hal@example.com" },
  hasAddress: true,
  isInsurance: true,
  insurance: { carrier: "State Farm", claimNumber: "C-1", deductibleCents: 100000 },
  rep: { name: "Sal", phone: "8015550101", email: "sal@example.com" },
  contract: { deductibleTiming: "signing", estimatedStart: "2027-02-01", estimatedCompletion: "2027-02-03" },
  scopeCount: 3,
  company: { address: "1 Main St", phone: "8015550102", licenseNumber: "123", warrantyUrl: "https://x.com" },
  contractCount: 1,
};

describe("missingForContract", () => {
  it("is empty when everything is filled in", () => {
    expect(missingForContract(ready)).toEqual([]);
  });
  it("lists what's missing, with where to fix it", () => {
    const missing = missingForContract({ ...ready, contract: null, scopeCount: 0 });
    expect(missing.map((m) => [m.key, m.fix])).toEqual([
      ["deductibleTiming", "contract"],
      ["scope", "contract"],
      ["estimatedStart", "contract"],
      ["estimatedCompletion", "contract"],
    ]);
  });
  it("a retail job doesn't need insurance details", () => {
    const retail = { ...ready, isInsurance: false, insurance: { carrier: null, claimNumber: null, deductibleCents: null }, contract: { ...ready.contract!, deductibleTiming: null } };
    expect(missingForContract(retail)).toEqual([]);
  });
  it("a $0 deductible counts as filled in", () => {
    expect(missingForContract({ ...ready, insurance: { ...ready.insurance, deductibleCents: 0 } })).toEqual([]);
  });
  it("asks for a sales rep before their details", () => {
    expect(missingForContract({ ...ready, rep: null }).map((m) => m.key)).toEqual(["rep"]);
    expect(missingForContract({ ...ready, rep: { name: "Sal", phone: null, email: null } }).map((m) => m.key)).toEqual([
      "repPhone",
      "repEmail",
    ]);
  });
  it("company details point to Settings", () => {
    const missing = missingForContract({ ...ready, company: { address: null, phone: null, licenseNumber: null, warrantyUrl: null } });
    expect(missing.every((m) => m.fix === "company")).toBe(true);
    expect(missing).toHaveLength(4);
  });
});

it("out of pocket is the deductible plus upgrades", () => {
  expect(outOfPocketCents(100000, 25050)).toBe(125050);
  expect(outOfPocketCents(100000, null)).toBe(100000);
  expect(outOfPocketCents(null, 5000)).toBe(5000);
  expect(outOfPocketCents(null, null)).toBeNull();
});
