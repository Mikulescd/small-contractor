import { describe, expect, it } from "vitest";

import { isNoticeKind, NOTICE_KINDS, withKind } from "./kinds";

describe("notice kinds", () => {
  it("knows the eleven kinds", () => {
    expect(NOTICE_KINDS).toHaveLength(11);
    expect(isNoticeKind("reminder")).toBe(true);
    expect(isNoticeKind("party")).toBe(false);
  });

  it("turns one kind on or off and keeps the usual order", () => {
    expect(withKind(["reminder", "scheduled"], "cancelled", true)).toEqual(["scheduled", "cancelled", "reminder"]);
    expect(withKind(["scheduled", "reminder"], "scheduled", false)).toEqual(["reminder"]);
    expect(withKind(["scheduled"], "scheduled", true)).toEqual(["scheduled"]);
  });
});
