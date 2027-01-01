import { describe, expect, it } from "vitest";

import { CREW_NOTICE_KINDS, isNoticeKind, NOTICE_KINDS, SALES_NOTICE_KINDS, withKind } from "./kinds";

it("splits the kinds between Crew settings and Sales settings, each once", () => {
  expect(SALES_NOTICE_KINDS).toEqual([
    "choose_tier",
    "sign_agreement",
    "countersign",
    "agreement_signed",
    "agreement_declined",
    "contract_sign",
    "contract_signed",
  ]);
  expect(CREW_NOTICE_KINDS).toEqual(["scheduled", "changed", "cancelled", "reminder", "text_crew", "text_leaders"]);
  expect([...CREW_NOTICE_KINDS, ...SALES_NOTICE_KINDS].sort()).toEqual([...NOTICE_KINDS].sort());
});

describe("notice kinds", () => {
  it("knows the thirteen kinds", () => {
    expect(NOTICE_KINDS).toHaveLength(13);
    expect(isNoticeKind("reminder")).toBe(true);
    expect(isNoticeKind("party")).toBe(false);
  });

  it("turns one kind on or off and keeps the usual order", () => {
    expect(withKind(["reminder", "scheduled"], "cancelled", true)).toEqual(["scheduled", "cancelled", "reminder"]);
    expect(withKind(["scheduled", "reminder"], "scheduled", false)).toEqual(["reminder"]);
    expect(withKind(["scheduled"], "scheduled", true)).toEqual(["scheduled"]);
  });
});
